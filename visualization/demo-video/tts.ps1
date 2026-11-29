# Narration with the Spanish voice that ships with Windows (System.Speech, offline). One WAV per scene.
# Usage: powershell -File tts.ps1 -Out <folder> [-Rate 0]
param(
  [Parameter(Mandatory = $true)][string]$Out,
  [int]$Rate = 0
)
Add-Type -AssemblyName System.Speech
$scenes = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot "narration.json") | ConvertFrom-Json
New-Item -ItemType Directory -Force $Out | Out-Null
foreach ($scene in $scenes) {
  $speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $speaker.SelectVoice("Microsoft Sabina Desktop")
  $speaker.Rate = $Rate
  $speaker.SetOutputToWaveFile((Join-Path $Out ($scene.id + ".wav")))
  $speaker.Speak($scene.text)
  $speaker.Dispose()
}
Write-Output "done"
