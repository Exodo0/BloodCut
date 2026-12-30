$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
    Add-Type -AssemblyName System.Speech
    $request = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try {
        if ($request.action -eq 'voices') {
            $voices = @($synth.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
                @{ name = $_.VoiceInfo.Name; culture = $_.VoiceInfo.Culture.Name; gender = $_.VoiceInfo.Gender.ToString() }
            })
            [Console]::WriteLine((ConvertTo-Json -InputObject $voices -Depth 4 -Compress))
        } elseif ($request.action -eq 'synthesize') {
            $synth.SelectVoice([string]$request.voice)
            $synth.Rate = [int]$request.rate
            $synth.Volume = [int]$request.volume
            $synth.SetOutputToWaveFile([string]$request.file)
            try { $synth.Speak([string]$request.text) }
            finally { $synth.SetOutputToNull() }
            [Console]::WriteLine('{"ok":true}')
        } else { throw 'Invalid action' }
    } finally { $synth.Dispose() }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
