[CmdletBinding()]
param(
    [ValidateSet('Start', 'Check', 'Seed', 'Stop', 'OfficialSnapshot')]
    [string] $Action = 'Check',
    [string] $MongodPath = 'mongod.exe',
    [string] $MavenRepository = (Join-Path $env:USERPROFILE '.m2\repository')
)

$ErrorActionPreference = 'Stop'
$databaseDir = Split-Path -Parent $PSScriptRoot
$replicaDir = Join-Path $databaseDir 'checkout-replica.local'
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

if ($Action -eq 'Start') {
    $listener = [System.Net.Sockets.TcpClient]::new()
    try {
        $listener.Connect('127.0.0.1', 27018)
        throw 'Port 27018 is already in use. Run Check to identify the replica.'
    } catch [System.Net.Sockets.SocketException] {
        if ($_.Exception.SocketErrorCode -ne 'ConnectionRefused') { throw }
    } finally {
        $listener.Dispose()
    }

    $mongod = (Get-Command $MongodPath -CommandType Application).Source
    New-Item -ItemType Directory -Path $replicaDir -Force | Out-Null
    $log = Join-Path $replicaDir 'mongod.log'
    $argsList = "--bind_ip 127.0.0.1 --port 27018 --replSet shoestore-rs --dbpath `"$replicaDir`" --logpath `"$log`" --logappend"
    $process = Start-Process -FilePath $mongod -ArgumentList $argsList -WindowStyle Hidden -PassThru
    Write-Output "Started isolated mongod process $($process.Id)."
    & java --class-path $classpath $javaTool init
} elseif ($Action -eq 'Seed') {
    & java --class-path $classpath $javaTool seed $databaseDir
} elseif ($Action -eq 'Stop') {
    & java --class-path $classpath $javaTool stop $replicaDir
} elseif ($Action -eq 'OfficialSnapshot') {
    & java --class-path $classpath $javaTool official-snapshot
} else {
    & java --class-path $classpath $javaTool check
}

if ($LASTEXITCODE -ne 0) { throw "Replica command $Action failed with exit code $LASTEXITCODE." }
