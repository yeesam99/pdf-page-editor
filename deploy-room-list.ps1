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
    'frontend/block-online.html', 'frontend/maze-online.html',
    'frontend/puyo-game.html', 'frontend/code-game.html',
    'frontend/water-game.html', 'frontend/penguin-game.html',
    'frontend/room-directory.js', 'frontend/room-directory.css',
    'game-server/server.cjs', 'game-server/room-directory.cjs',
    'game-server/test/room-directory.test.cjs',
    'game-server/package.json', 'game-server/package-lock.json',
    'ROOM_DIRECTORY_README.md', 'deploy-room-list.ps1'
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
    Invoke-CheckedNative 'git' @('commit', '-m', 'Fix room directory disconnect checks and update ws')
} elseif ($diffExit -ne 0) {
    throw 'Could not inspect the staged diff.'
}
Invoke-CheckedNative 'git' @('push', 'origin', 'main')
Write-Host 'Push completed. Check both frontend and game-server deployments in Render.'
