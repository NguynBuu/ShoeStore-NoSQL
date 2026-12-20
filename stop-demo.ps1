[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$runtime = Join-Path $root '.demo-runtime.local'
$statePath = Join-Path $runtime 'processes.json'
$replicaScript = Join-Path $root 'database\scripts\checkout-replica.ps1'

function Get-OwnedProcess($Record) {
    if (!$Record) { return }
    try {
        $process = Get-Process -Id ([int]$Record.id) -ErrorAction Stop
        if ($process.StartTime.ToUniversalTime().Ticks.ToString() -eq [string]$Record.started) {
            return $process
        }
    } catch { }
}

function Save-State {
    $tempPath = "$statePath.tmp"
    $state | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $tempPath -Encoding UTF8
    [IO.File]::Replace($tempPath, $statePath, [NullString]::Value)
}

function Get-PortOwners([int] $Port) {
    $pattern = "^\s*TCP\s+\S+:${Port}\s+(?:0\.0\.0\.0|\[::\]):0\s+.+?\s+(\d+)\s*$"
    @(& netstat.exe -ano | ForEach-Object {
        if ($_ -match $pattern) { [int]$Matches[1] }
    } | Select-Object -Unique)
}

function Stop-App([string] $Service) {
    $record = $state.$Service
    if (!$record) { return }
    $process = Get-OwnedProcess $record
    if ($process) {
        # Chỉ dừng cây tiến trình khi cả PID và thời điểm khởi động đều khớp.
        & taskkill.exe /PID $process.Id /T /F
        $deadline = (Get-Date).AddSeconds(15)
        while ((Get-OwnedProcess $record) -and (Get-Date) -lt $deadline) {
            Start-Sleep -Milliseconds 500
        }
        if (Get-OwnedProcess $record) { throw "Không thể dừng PID $($process.Id)." }
    }
    $state.$Service = $null
    Save-State
    Write-Host "Đã dừng $Service."
}

New-Item -ItemType Directory -Path $runtime -Force | Out-Null
$lock = $null
$oldJavaHome = $env:JAVA_HOME
$oldPath = $env:PATH
try {
    try {
        $lock = [IO.File]::Open((Join-Path $runtime 'operation.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch {
        throw 'Một script start-demo hoặc stop-demo đang chạy. Chờ script đó hoàn tất.'
    }

    if (!(Test-Path -LiteralPath $statePath -PathType Leaf)) {
        Write-Host 'Không có tiến trình demo do start-demo.ps1 quản lý.'
        return
    }
    $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($state.version -ne 1) { throw 'File trạng thái demo không hợp lệ.' }

    $issues = @()
    foreach ($service in 'frontend', 'backend') {
        try { Stop-App $service } catch { $issues += $_.Exception.Message }
    }

    $mongoProcess = Get-OwnedProcess $state.mongo
    if ($mongoProcess -and !$issues.Count) {
        try {
            $portOwners = @(Get-PortOwners 27019)
            if ($mongoProcess.Id -notin $portOwners) {
                throw 'MongoDB do script khởi động chưa lắng nghe trên cổng 27019. Chờ MongoDB sẵn sàng rồi chạy lại stop-demo.ps1.'
            }

            if ($state.javaHome -and (Test-Path -LiteralPath (Join-Path $state.javaHome 'bin\java.exe') -PathType Leaf)) {
                $env:JAVA_HOME = $state.javaHome
                $env:PATH = "$(Join-Path $state.javaHome 'bin');$oldPath"
            }
            # Công cụ hiện có kiểm tra replica set, cổng và dbPath trước lệnh shutdown.
            & $replicaScript -Environment Demo -Action Stop -MavenRepository $state.mavenRepository
            $deadline = (Get-Date).AddSeconds(30)
            while ((Get-OwnedProcess $state.mongo) -and (Get-Date) -lt $deadline) {
                Start-Sleep -Milliseconds 500
            }
            if (Get-OwnedProcess $state.mongo) { throw 'MongoDB chưa hoàn tất shutdown. Hãy chạy lại stop-demo.ps1.' }
            Write-Host 'MongoDB Demo đã dừng an toàn.'
            $state.mongo = $null
            Save-State
        } catch { $issues += $_.Exception.Message }
    } elseif (!$mongoProcess) {
        $state.mongo = $null
        Save-State
        if (@(Get-PortOwners 27019).Count) {
            Write-Host 'MongoDB đang chạy ngoài phạm vi quản lý của start-demo.ps1. Tiến trình này được giữ nguyên.'
        }
    }

    if ($issues.Count) {
        throw ("Chưa dừng hết tiến trình demo. " + ($issues -join ' '))
    }
    Remove-Item -LiteralPath $statePath
    Write-Host 'Đã dừng demo. Dữ liệu MongoDB được giữ nguyên.' -ForegroundColor Green
} finally {
    $env:JAVA_HOME = $oldJavaHome
    $env:PATH = $oldPath
    if ($lock) { $lock.Dispose() }
}
