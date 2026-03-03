# Favorites to Chrome - Native Messaging Host
#
# Reads Internet Explorer favorites from the Windows Favorites Bar directory
# (C:\Users\{USER}\Favorites\Links) and returns them as JSON via the Chrome
# native messaging protocol (length-prefixed JSON over stdio).

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# --- Native messaging helpers ------------------------------------------------

function Read-NativeMessage {
    $stdin = [System.Console]::OpenStandardInput()

    # Read 4-byte little-endian message length.
    $lengthBuf = New-Object byte[] 4
    $bytesRead = $stdin.Read($lengthBuf, 0, 4)
    if ($bytesRead -ne 4) {
        return $null
    }

    $length = [System.BitConverter]::ToUInt32($lengthBuf, 0)
    if ($length -eq 0 -or $length -gt 1048576) {
        return $null
    }

    # Read the JSON payload.
    $msgBuf = New-Object byte[] $length
    $totalRead = 0
    while ($totalRead -lt $length) {
        $n = $stdin.Read($msgBuf, $totalRead, $length - $totalRead)
        if ($n -eq 0) { break }
        $totalRead += $n
    }

    return [System.Text.Encoding]::UTF8.GetString($msgBuf, 0, $totalRead)
}

function Write-NativeMessage {
    param([string]$Json)

    $stdout = [System.Console]::OpenStandardOutput()
    $payload = [System.Text.Encoding]::UTF8.GetBytes($Json)
    $lengthBuf = [System.BitConverter]::GetBytes([uint32]$payload.Length)

    $stdout.Write($lengthBuf, 0, 4)
    $stdout.Write($payload, 0, $payload.Length)
    $stdout.Flush()
}

# --- Favorites reading -------------------------------------------------------

function Get-FavoritesTree {
    param([string]$Path)

    $items = @()

    if (-not (Test-Path -LiteralPath $Path)) {
        return $items
    }

    $entries = Get-ChildItem -LiteralPath $Path -ErrorAction SilentlyContinue |
               Sort-Object Name

    foreach ($entry in $entries) {
        if ($entry.PSIsContainer) {
            $children = Get-FavoritesTree -Path $entry.FullName
            $items += [PSCustomObject]@{
                name     = $entry.Name
                type     = 'folder'
                children = @($children)
            }
        }
        elseif ($entry.Extension -eq '.url' -or $entry.Extension -eq '.website') {
            $url = ''
            $lines = Get-Content -LiteralPath $entry.FullName -ErrorAction SilentlyContinue
            foreach ($line in $lines) {
                if ($line -match '^URL=(.+)$') {
                    $url = $Matches[1].Trim()
                    break
                }
            }
            if ($url) {
                $items += [PSCustomObject]@{
                    name = $entry.BaseName
                    type = 'link'
                    url  = $url
                }
            }
        }
    }

    return $items
}

# --- Main --------------------------------------------------------------------

try {
    # Read the incoming request (we don't inspect it; any message triggers a read).
    $null = Read-NativeMessage

    # Resolve the Favorites Bar path.
    $favoritesRoot = [System.Environment]::GetFolderPath('Favorites')
    $favoritesBarPath = Join-Path $favoritesRoot 'Links'

    $favorites = @(Get-FavoritesTree -Path $favoritesBarPath)

    $response = [PSCustomObject]@{
        success   = $true
        favorites = @($favorites)
    }

    $json = $response | ConvertTo-Json -Depth 20 -Compress
    Write-NativeMessage -Json $json
}
catch {
    $errorResponse = [PSCustomObject]@{
        success = $false
        error   = $_.Exception.Message
    }
    $json = $errorResponse | ConvertTo-Json -Compress
    Write-NativeMessage -Json $json
}
