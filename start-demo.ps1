[CmdletBinding()]
param(
    [string] $MongodPath,
    [string] $MavenRepository = (Join-Path $env:USERPROFILE '.m2\repository'),
    [ValidateRange(30, 1800)]
    [int] $StartupTimeoutSeconds = 300
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$runtime = Join-Path $root '.demo-runtime.local'
$statePath = Join-Path $runtime 'processes.json'
$replicaScript = Join-Path $root 'database\scripts\checkout-replica.ps1'
$demoUri = 'mongodb://127.0.0.1:27019/ShoeStore_demo?replicaSet=shoestore-demo-rs'
$backendPath = Join-Path $root 'backend'
$frontendPath = Join-Path $root 'frontend'
$stripeConfigPath = Join-Path $root '.env.stripe.local'

function Get-StripeEnvironment {
    # Explicit defaults also override any Stripe variables inherited from Windows.
    $config = @{
        STRIPE_ENABLED = 'false'
        STRIPE_SECRET_KEY = ''
        STRIPE_WEBHOOK_SECRET = ''
        STRIPE_RETURN_BASE_URL = 'http://localhost:5173'
    }
    if (!(Test-Path -LiteralPath $stripeConfigPath)) {
        Write-Host 'Stripe Sandbox: disabled (no local configuration). COD is available.'
        return $config
    }

    $values = @{}
    try {
        foreach ($line in (Get-Content -LiteralPath $stripeConfigPath -Encoding UTF8 -ErrorAction Stop)) {
            $entry = $line.Trim()
            if (!$entry -or $entry.StartsWith('#')) { continue }
            $parts = $entry.Split('=', 2)
            $name = $parts[0].Trim()
            if ($parts.Count -ne 2 -or !$config.ContainsKey($name) -or $values.ContainsKey($name)) {
                throw 'Invalid Stripe configuration entry.'
            }
            $values[$name] = $parts[1].Trim()
        }
        if ($values.STRIPE_ENABLED -eq 'true') {
            if ($values.STRIPE_SECRET_KEY -cnotmatch '^sk_test_[A-Za-z0-9_]+$' -or
                $values.STRIPE_WEBHOOK_SECRET -cnotmatch '^whsec_[A-Za-z0-9_]+$' -or
                ($values.ContainsKey('STRIPE_RETURN_BASE_URL') -and $values.STRIPE_RETURN_BASE_URL -cne 'http://localhost:5173')) {
                throw 'Invalid Sandbox credentials or return URL.'
            }
            $config.STRIPE_ENABLED = 'true'
            $config.STRIPE_SECRET_KEY = $values.STRIPE_SECRET_KEY
            $config.STRIPE_WEBHOOK_SECRET = $values.STRIPE_WEBHOOK_SECRET
            Write-Host 'Stripe Sandbox: enabled for this backend process.'
        } elseif ($values.ContainsKey('STRIPE_ENABLED') -and $values.STRIPE_ENABLED -ne 'false') {
            throw 'Invalid Stripe enabled flag.'
        } else {
            Write-Host 'Stripe Sandbox: disabled. COD is available.'
        }
    } catch {
        # Never display file contents, credentials, or parser exceptions.
        Write-Warning 'Invalid .env.stripe.local configuration. Stripe Sandbox is disabled; COD is available.'
    }
    return $config
}

function Get-ProcessRecord([System.Diagnostics.Process] $Process) {
    [pscustomobject]@{
        id = $Process.Id
        started = $Process.StartTime.ToUniversalTime().Ticks.ToString()
    }
}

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
    if (Test-Path -LiteralPath $statePath) {
        [IO.File]::Replace($tempPath, $statePath, [NullString]::Value)
    } else {
        [IO.File]::Move($tempPath, $statePath)
    }
}

function Test-PortListening([int] $Port) {
    return [bool]([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object Port -eq $Port | Select-Object -First 1)
}

function Get-PortOwners([int] $Port) {
    # netstat dùng được trong PowerShell thường, kể cả khi WMI/CIM bị giới hạn.
    $pattern = "^\s*TCP\s+\S+:${Port}\s+(?:0\.0\.0\.0|\[::\]):0\s+.+?\s+(\d+)\s*$"
    @(& netstat.exe -ano | ForEach-Object {
        if ($_ -match $pattern) { [int]$Matches[1] }
    } | Select-Object -Unique)
}

function Get-ReadyResponse([string] $Service) {
    try {
        if ($Service -eq 'backend') {
            $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/api/health' -TimeoutSec 4
            if ($health.status -eq 'UP' -and $health.database -ceq 'ShoeStore_demo') { return $true }
        } else {
            $response = Invoke-WebRequest -Uri 'http://127.0.0.1:5173/' -UseBasicParsing -TimeoutSec 4
            if ($response.StatusCode -eq 200) { return $true }
        }
    } catch { }
    return $false
}

function Wait-AppReady([string] $Service, [int] $Port) {
    $deadline = (Get-Date).AddSeconds($StartupTimeoutSeconds)
    do {
        if (!(Get-OwnedProcess $state.$Service)) {
            throw "$Service đã thoát. Xem cửa sổ $Service hoặc log Backend trong $runtime."
        }
        if (Get-ReadyResponse $Service) {
            $owners = @(Get-PortOwners $Port)
            if (!$owners.Count) { throw "Không xác định được PID đang giữ cổng $Port." }
            if ($owners.Count -ne 1 -or $owners[0] -ne $state.$Service.id) {
                throw "Cổng $Port thuộc tiến trình khác."
            }
            return
        }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    throw "$Service chưa sẵn sàng sau $StartupTimeoutSeconds giây. Xem cửa sổ $Service hoặc log Backend trong $runtime."
}

function Find-Jdk21 {
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += (Join-Path $env:JAVA_HOME.Trim('"') 'bin\java.exe') }
    $command = Get-Command java.exe -CommandType Application -ErrorAction SilentlyContinue
    if ($command) { $candidates += $command.Source }
    foreach ($javaPath in ($candidates | Select-Object -Unique)) {
        if (!(Test-Path -LiteralPath $javaPath -PathType Leaf)) { continue }
        $bin = Split-Path -Parent $javaPath
        if (!(Test-Path -LiteralPath (Join-Path $bin 'javac.exe') -PathType Leaf)) { continue }
        $versionLines = @(& $javaPath --version)
        $version = $versionLines | Select-Object -First 1
        if ($LASTEXITCODE -eq 0 -and $version -match '^(?:openjdk|java)\s+21(?:[.\s-]|$)') {
            Write-Host "JDK: $version"
            return (Split-Path -Parent $bin)
        }
    }
    throw 'Cần JDK 21. Cài JDK và đặt JAVA_HOME hoặc thêm bin của JDK 21 vào PATH.'
}

function Find-Mongod {
    if ($MongodPath) {
        $candidate = $MongodPath
        if (Test-Path -LiteralPath $candidate -PathType Container) {
            $candidate = Join-Path $candidate 'mongod.exe'
            if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) {
                $candidate = Join-Path $MongodPath 'bin\mongod.exe'
            }
        }
        if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) {
            throw "Không tìm thấy mongod.exe tại $MongodPath."
        }
        return (Resolve-Path -LiteralPath $candidate).Path
    }

    $command = Get-Command mongod.exe -CommandType Application -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }

    $folders = @($env:ProgramFiles, ${env:ProgramFiles(x86)}) | Where-Object { $_ } | Select-Object -Unique
    foreach ($folder in $folders) {
        $server = Join-Path $folder 'MongoDB\Server'
        if (Test-Path -LiteralPath $server -PathType Container) {
            foreach ($versionDir in (Get-ChildItem -LiteralPath $server -Directory | Sort-Object Name -Descending)) {
                $candidate = Join-Path $versionDir.FullName 'bin\mongod.exe'
                if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
            }
        }
    }
    foreach ($drive in (Get-PSDrive -PSProvider FileSystem)) {
        $candidate = Join-Path $drive.Root 'MongoDB\bin\mongod.exe'
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
    }
    throw 'Không tìm thấy mongod.exe. Chạy lại với -MongodPath "C:\...\bin\mongod.exe".'
}

function Invoke-MavenPackage {
    Push-Location $backendPath
    try {
        # Maven Wrapper 3.3.4 truy cập Target[0] ngay cả khi .m2 là thư mục thường
        # trên PowerShell 5.1. Dùng phần bootstrap có sẵn với phép đọc Target an toàn.
        $bootstrap = @"
`$ProgressPreference = 'SilentlyContinue'
`$scriptDir = (Get-Location).Path
`$script = 'mvnw.cmd'
`$wrapper = Get-Content -LiteralPath 'mvnw.cmd' -Raw
`$wrapper = `$wrapper.Replace('(Get-Item `$MAVEN_M2_PATH).Target[0]', '((Get-Item `$MAVEN_M2_PATH).Target | Select-Object -First 1)')
& ([scriptblock]::Create(`$wrapper))
"@
        $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($bootstrap))
        $windowsPowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
        $output = & $windowsPowerShell -NoProfile -EncodedCommand $encoded
        $mavenLine = $output | Where-Object { $_ -like 'MVN_CMD=*' } | Select-Object -Last 1
        if (!$mavenLine) {
            $output | Write-Host
            throw 'Maven Wrapper không thể chuẩn bị bản Maven. Kiểm tra Internet và quyền ghi thư mục .m2.'
        }
        $maven = $mavenLine.Substring('MVN_CMD='.Length)
        & $maven -ntp "-Dmaven.repo.local=$MavenRepository" '-Dmaven.test.skip=true' package
        if ($LASTEXITCODE -ne 0) { throw 'Maven không thể đóng gói Backend.' }
    } finally { Pop-Location }
}

function Start-App([string] $Service, [string] $Directory, [string] $Executable, [string[]] $Arguments, [hashtable] $Environment) {
    $saved = @{}
    try {
        foreach ($name in $Environment.Keys) {
            $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
            [Environment]::SetEnvironmentVariable($name, [string]$Environment[$name], 'Process')
        }
        $process = Start-Process -FilePath $Executable -WorkingDirectory $Directory -ArgumentList $Arguments -WindowStyle Normal -PassThru
        $state.$Service = Get-ProcessRecord $process
        Save-State
        Write-Host "Đã mở cửa sổ $Service (PID $($process.Id))."
    } finally {
        foreach ($name in $saved.Keys) {
            [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process')
        }
    }
}

function Show-Ready {
    Write-Host ''
    Write-Host 'ShoeStore demo đã sẵn sàng!' -ForegroundColor Green
    Write-Host 'Website: http://localhost:5173/'
    Write-Host 'Admin:   http://localhost:5173/admin'
    Write-Host 'Health:  http://localhost:8080/api/health'
    Write-Host "Compass: $demoUri"
    Write-Host 'Dừng bằng .\stop-demo.ps1'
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

    if (Test-Path -LiteralPath $statePath) {
        $state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($state.version -ne 1) { throw 'File trạng thái demo không hợp lệ.' }
    } else {
        $state = [pscustomobject]@{ version = 1; javaHome = $null; mavenRepository = $null; mongo = $null; backend = $null; frontend = $null }
    }

    $backendRunning = [bool](Get-OwnedProcess $state.backend)
    $frontendRunning = [bool](Get-OwnedProcess $state.frontend)
    if ($backendRunning -or $frontendRunning) {
        if ($backendRunning -and $frontendRunning -and (Get-ReadyResponse 'backend') -and (Get-ReadyResponse 'frontend')) {
            $backendOwners = @(Get-PortOwners 8080)
            $frontendOwners = @(Get-PortOwners 5173)
            if ($backendOwners.Count -eq 1 -and $backendOwners[0] -eq $state.backend.id -and
                $frontendOwners.Count -eq 1 -and $frontendOwners[0] -eq $state.frontend.id) {
                Show-Ready
                return
            }
        }
        throw 'Một phần demo vẫn đang chạy hoặc chưa sẵn sàng. Chạy .\stop-demo.ps1 rồi thử lại.'
    }

    foreach ($port in 8080, 5173) {
        if (Test-PortListening $port) {
            throw "Cổng $port đang được tiến trình khác sử dụng. Dừng tiến trình đó hoặc giải phóng cổng trước khi chạy demo."
        }
    }

    Write-Host 'Kiểm tra môi trường...'
    $javaHome = Find-Jdk21
    $env:JAVA_HOME = $javaHome
    $env:PATH = "$(Join-Path $javaHome 'bin');$oldPath"
    $node = Get-Command node.exe -CommandType Application -ErrorAction Stop
    $npm = Get-Command npm.cmd -CommandType Application -ErrorAction Stop
    $nodeVersion = (& $node.Source --version).TrimStart('v')
    if ($LASTEXITCODE -ne 0 -or [version]$nodeVersion -lt [version]'22.22.0') {
        throw 'Cần Node.js 22.22 trở lên (khuyến nghị 24 LTS).'
    }
    Write-Host "Node.js: $nodeVersion; npm: $(& $npm.Source --version)"
    if ($LASTEXITCODE -ne 0) { throw 'Không thể chạy npm.' }
    $mongod = Find-Mongod
    $mongoVersionLines = @(& $mongod --version)
    $mongoVersion = $mongoVersionLines | Select-Object -First 1
    if ($LASTEXITCODE -ne 0 -or !$mongoVersion) { throw 'Không thể chạy mongod.exe.' }
    Write-Host "MongoDB: $mongoVersion ($mongod)"

    $MavenRepository = [IO.Path]::GetFullPath($MavenRepository)
    $state.javaHome = $javaHome
    $state.mavenRepository = $MavenRepository
    if (!(Get-OwnedProcess $state.mongo)) { $state.mongo = $null }
    $state.backend = $null
    $state.frontend = $null
    Save-State

    Write-Host 'Chuẩn bị dependencies và đóng gói Backend (không chạy test)...'
    Invoke-MavenPackage
    $pom = [xml](Get-Content -LiteralPath (Join-Path $backendPath 'pom.xml') -Raw)
    $jarName = "$($pom.project.artifactId)-$($pom.project.version).jar"
    $jarPath = (Resolve-Path -LiteralPath (Join-Path $backendPath "target\$jarName")).Path

    Push-Location $frontendPath
    try {
        $install = !(Test-Path -LiteralPath 'node_modules\vite\bin\vite.js' -PathType Leaf)
        if (!$install) {
            & $npm.Source ls --depth=0 --silent | Out-Null
            $install = $LASTEXITCODE -ne 0
        }
        if ($install) {
            Write-Host 'Cài dependencies Frontend...'
            & $npm.Source ci --no-audit --no-fund
            if ($LASTEXITCODE -ne 0) { throw 'npm ci thất bại.' }
        }
        if (!(Test-Path -LiteralPath '.env.local')) { Copy-Item -LiteralPath '.env.example' -Destination '.env.local' }
    } finally { Pop-Location }

    Write-Host 'Khởi động hoặc kiểm tra MongoDB Demo...'
    & $replicaScript -Environment Demo -Action Start -MongodPath $mongod -MavenRepository $MavenRepository | ForEach-Object {
        Write-Host $_
        if ($_ -match '^Started Demo mongod process (\d+)\.$') {
            $state.mongo = Get-ProcessRecord (Get-Process -Id ([int]$Matches[1]) -ErrorAction Stop)
            Save-State
        }
    }
    if (!$state.mongo) { Write-Host 'MongoDB Demo đã được khởi động từ bên ngoài. Script sẽ dùng lại tiến trình này.' }
    # Seed kiểm tra toàn bộ collection và chỉ nhập khi database chưa có document.
    & $replicaScript -Environment Demo -Action Seed -MavenRepository $MavenRepository

    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [Convert]::ToBase64String($bytes)
    $javaExecutable = Join-Path $javaHome 'bin\java.exe'
    $backendEnvironment = @{
        JWT_SECRET = $secret
        JWT_EXPIRATION_SECONDS = '3600'
        SHOESTORE_MONGODB_URI = $demoUri
        SPRING_MONGODB_URI = $demoUri
        SHOESTORE_UPLOADS_DIRECTORY = (Resolve-Path -LiteralPath (Join-Path $root 'uploads')).Path
        SERVER_PORT = '8080'
        SERVER_ADDRESS = '127.0.0.1'
        SPRING_DEVTOOLS_RESTART_ENABLED = 'false'
        LOGGING_FILE_NAME = (Join-Path $runtime 'backend.log')
    }
    $stripeEnvironment = Get-StripeEnvironment
    foreach ($name in $stripeEnvironment.Keys) {
        $backendEnvironment[$name] = $stripeEnvironment[$name]
    }
    Start-App 'backend' $backendPath $javaExecutable @('-jar', ('"' + $jarPath + '"')) $backendEnvironment
    $stripeEnvironment = $null
    $backendEnvironment = $null
    $secret = $null
    Write-Host 'Chờ Backend và health API...'
    Wait-AppReady 'backend' 8080

    # npm run dev gọi Vite; chạy trực tiếp bằng Node để PID khớp tiến trình giữ cổng.
    $vitePath = Join-Path $frontendPath 'node_modules\vite\bin\vite.js'
    Start-App 'frontend' $frontendPath $node.Source @(('"' + $vitePath + '"'), '--host', '127.0.0.1', '--port', '5173', '--strictPort') @{
        VITE_API_BASE_URL = 'http://localhost:8080/api'
    }
    Write-Host 'Chờ Frontend...'
    Wait-AppReady 'frontend' 5173
    Show-Ready
} catch {
    Write-Host "Khởi động thất bại. Nếu có tiến trình đã mở, chạy .\stop-demo.ps1. Log: $runtime" -ForegroundColor Yellow
    throw
} finally {
    $env:JAVA_HOME = $oldJavaHome
    $env:PATH = $oldPath
    if ($lock) { $lock.Dispose() }
}
