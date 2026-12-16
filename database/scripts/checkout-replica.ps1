[CmdletBinding()]
param(
    [ValidateSet('Start', 'Check', 'Seed', 'Stop', 'OfficialSnapshot', 'BackupOriginal', 'BackupDemo',
        'RestoreCheck', 'ApplyIndexes', 'SyncImages', 'DemoSnapshot', 'ResetDemo')]
    [string] $Action = 'Check',
    [ValidateSet('Test', 'Demo')]
    [string] $Environment = 'Test',
    [string] $MongodPath = 'mongod.exe',
    [string] $MavenRepository = (Join-Path $env:USERPROFILE '.m2\repository'),
    [string] $ArchiveName = '',
    [string] $ConfirmReset = ''
)

$ErrorActionPreference = 'Stop'
$databaseDir = Split-Path -Parent $PSScriptRoot
$demoActions = 'BackupOriginal','BackupDemo','RestoreCheck','ApplyIndexes','SyncImages','DemoSnapshot','ResetDemo'
if ($Action -in $demoActions -and $Environment -ne 'Demo') {
    throw "Action $Action requires -Environment Demo."
}
if ($Action -eq 'ResetDemo' -and $ConfirmReset -cne 'ShoeStore_demo') {
    throw 'ResetDemo requires -ConfirmReset ShoeStore_demo.'
}
if ($Action -eq 'RestoreCheck' -and !$ArchiveName) {
    throw 'RestoreCheck requires the -ArchiveName printed by BackupOriginal or BackupDemo.'
}

if ($Environment -eq 'Demo') {
    $port = 27019
    $replicaSet = 'shoestore-demo-rs'
    $replicaDir = Join-Path $databaseDir 'website-demo.local\data'
} else {
    $port = 27018
    $replicaSet = 'shoestore-rs'
    $replicaDir = Join-Path $databaseDir 'checkout-replica.local'
}
$javaTool = Join-Path $PSScriptRoot 'CheckoutReplicaTool.java'
$driverVersion = '5.8.1'
$driverJars = foreach ($artifact in 'bson','bson-record-codec','mongodb-driver-core','mongodb-driver-sync') {
    $jar = Join-Path $MavenRepository "org\mongodb\$artifact\$driverVersion\$artifact-$driverVersion.jar"
    if (!(Test-Path -LiteralPath $jar -PathType Leaf)) {
        throw "Missing MongoDB driver artifact: $jar. Build the backend first or set -MavenRepository."
    }
    $jar
}
$classpath = $driverJars -join ';'
$toolAction = $Action
if ($Action -eq 'Start') {
    $listener = [System.Net.Sockets.TcpClient]::new()
    $listening = $false
    try {
        $listener.Connect('127.0.0.1', $port)
        $listening = $true
    } catch [System.Net.Sockets.SocketException] {
        if ($_.Exception.SocketErrorCode -ne 'ConnectionRefused') { throw }
    } finally {
        $listener.Dispose()
    }

    if ($listening) {
        $toolAction = 'Check'
    } else {
        $mongod = (Get-Command $MongodPath -CommandType Application).Source
        New-Item -ItemType Directory -Path $replicaDir -Force | Out-Null
        $log = Join-Path $replicaDir 'mongod.log'
        $argsList = "--bind_ip 127.0.0.1 --port $port --replSet $replicaSet --dbpath `"$replicaDir`" --logpath `"$log`" --logappend"
        $process = Start-Process -FilePath $mongod -ArgumentList $argsList -WindowStyle Hidden -PassThru
        Write-Output "Started $Environment mongod process $($process.Id)."
        $toolAction = 'Init'
    }
}

$archiveArgument = if ($ArchiveName) { $ArchiveName } else { '-' }
$resetArgument = if ($ConfirmReset) { $ConfirmReset } else { '-' }
& java --class-path $classpath $javaTool $toolAction $Environment $databaseDir $archiveArgument $resetArgument
if ($LASTEXITCODE -ne 0) { throw "Replica command $Action failed with exit code $LASTEXITCODE." }
