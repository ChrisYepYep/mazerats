param([string]$Dir, [int]$Kbps = 192)
# Encodes every .wav in $Dir to an .mp3 beside it with Windows' own
# Media Foundation MP3 encoder (WinRT MediaTranscoder). Keeps the sample
# rate and channel count of each source.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asTaskAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' })[0]

function Wait-Op($op, [Type]$type) {
    $t = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
    $t.Wait() | Out-Null
    return $t.Result
}
function Wait-Action($op) {
    $t = $asTaskAction.MakeGenericMethod([double]).Invoke($null, @($op))
    $t.Wait() | Out-Null
}

$transcoder = New-Object Windows.Media.Transcoding.MediaTranscoder
$folder = Wait-Op ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($Dir)) ([Windows.Storage.StorageFolder])

Get-ChildItem -LiteralPath $Dir -Filter *.wav | ForEach-Object {
    $src = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($_.FullName)) ([Windows.Storage.StorageFile])
    $srcProfile = Wait-Op ([Windows.Media.MediaProperties.MediaEncodingProfile]::CreateFromFileAsync($src)) ([Windows.Media.MediaProperties.MediaEncodingProfile])
    $profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp3([Windows.Media.MediaProperties.AudioEncodingQuality]::High)
    $profile.Audio.SampleRate = $srcProfile.Audio.SampleRate
    $profile.Audio.ChannelCount = $srcProfile.Audio.ChannelCount
    $profile.Audio.Bitrate = [uint32]($Kbps * 1000)
    $name = [IO.Path]::ChangeExtension($_.Name, '.mp3')
    $dst = Wait-Op ($folder.CreateFileAsync($name, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
    $prep = Wait-Op ($transcoder.PrepareFileTranscodeAsync($src, $dst, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
    if (-not $prep.CanTranscode) { throw "$($_.Name): cannot transcode ($($prep.FailureReason))" }
    Wait-Action ($prep.TranscodeAsync())
    "{0} -> {1}  {2} Hz x{3} @ {4} kbps" -f $_.Name, $name, $profile.Audio.SampleRate, $profile.Audio.ChannelCount, $Kbps
}
