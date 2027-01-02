# Invoke the project's read-only Windows OCR on the pinned MOE scans.
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$tmp=Join-Path $root 'tmp/pdfs'
$null=New-Item -Type Directory -Path $tmp -Force
$exe=Join-Path $tmp 'StandardScan.exe'
$net=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$ref=Get-ChildItem "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL\System.Runtime\*\System.Runtime.dll" | Select-Object -First 1
$refs=foreach($n in 'Storage','Media','Graphics','Globalization','Foundation','Data'){"/r:$env:WINDIR\System32\WinMetadata\Windows.$n.winmd"}
& "$net\csc.exe" /nologo /target:exe "/out:$exe" "/r:$net\System.Runtime.WindowsRuntime.dll" "/r:$($ref.FullName)" @refs "$root\guangzhou-policy\Scan.cs"
if($LASTEXITCODE){throw 'compile failed'}
$snap=Join-Path $root 'guangzhou-policy/snapshots/2027-01-01'
$groups='N03_05 N03_02 N03_14 N03_11','N03_03 N03_12 N03_15 N03_01','N03_06 N03_04 N03_09 N03_07','N03_13 N03_16 N03_17 N03_10 N03_08'
$workers=foreach($batch in $groups){
 Start-Process -FilePath $exe -WorkingDirectory $snap -ArgumentList $batch -WindowStyle Hidden -RedirectStandardOutput (Join-Path $tmp ($batch.Substring(0,6)+'.log')) -PassThru
}
$alt=Join-Path $PSScriptRoot 'local/2027-01-01'
foreach($id in 'NCP','NCQ'){
 if(Test-Path (Join-Path $alt "$id.bin")){
  $workers+=Start-Process -FilePath $exe -WorkingDirectory $alt -ArgumentList $id -WindowStyle Hidden -RedirectStandardOutput (Join-Path $tmp ($id+'.log')) -PassThru
 }
}
foreach($job in $workers){$job.WaitForExit(); if($job.ExitCode){throw 'ocr failed'}}
foreach($id in ($groups -split ' ')){Get-Item -LiteralPath "$snap\$id.ocr.txt" | Select-Object Name,Length}
