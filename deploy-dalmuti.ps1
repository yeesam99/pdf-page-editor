$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Invoke-CheckedNative {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command failed (exit $LASTEXITCODE). Deployment stopped."
    }
}

$branch = & git branch --show-current
if ($LASTEXITCODE -ne 0 -or $branch -ne 'main') {
    throw 'Run this script from the project main branch.'
}

# The entire script stops on failure, before any commit or push.
Invoke-CheckedNative 'npm.cmd' @('ci', '--prefix', 'game-server')
Invoke-CheckedNative 'npm.cmd' @('test', '--prefix', 'game-server')
Invoke-CheckedNative 'npm.cmd' @('audit', '--omit=dev', '--audit-level=high', '--prefix', 'game-server')

$files = @(
    'DALMUTI_README.md',
    'ROOM_DIRECTORY_README.md',
    'deploy-dalmuti.ps1',
    'deploy-room-list.ps1',
    'frontend/arcade.html',
    'frontend/dalmuti-core.js',
    'frontend/dalmuti-game.css',
    'frontend/dalmuti-game.html',
    'frontend/dalmuti-game.js',
    'game-server/dalmuti-service.cjs',
    'game-server/package-lock.json',
    'game-server/package.json',
    'game-server/room-directory.cjs',
    'game-server/server.cjs',
    'game-server/test/dalmuti-socket.test.cjs',
    'game-server/test/dalmuti.test.cjs',
    'game-server/test/room-directory.test.cjs'
)

# Refuse to include unrelated changes already staged by the user.
$staged = & git diff --cached --name-only
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect staged files.' }
$unrelated = @($staged | Where-Object { $_ -and $_ -notin $files })
if ($unrelated.Count -gt 0) {
    throw ('Unrelated files are staged. Review them first: ' + ($unrelated -join ', '))
}

Invoke-CheckedNative 'git' (@('add', '--') + $files)
& git diff --cached --quiet
$diffExit = $LASTEXITCODE
if ($diffExit -eq 1) {
    Invoke-CheckedNative 'git' @('commit', '-m', 'Add beginner-friendly Dalmuti with online rooms and AI practice')
} elseif ($diffExit -ne 0) {
    throw 'Could not inspect the staged diff.'
}
Invoke-CheckedNative 'git' @('push', 'origin', 'main')
Write-Host 'Push completed. Check both frontend and game-server deployments in Render.'
