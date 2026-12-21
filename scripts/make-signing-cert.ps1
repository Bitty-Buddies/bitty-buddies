# Makes a long-lasting self-signed "Bitty Buddies" code-signing certificate, so every release is signed
# with the same one (without it, each build makes its own). Run it once on your own PC:
#   powershell -ExecutionPolicy Bypass -File scripts\make-signing-cert.ps1
# It asks you for a password, then:
#   - saves bitty-buddies-signing.pfx (the private key: keep it safe, never commit it)
#   - saves bitty-buddies-signing.cer (the public part: install it on a PC to trust Bitty Buddies' signature there)
#   - copies the .pfx as base64 to your clipboard
# Then in GitHub: Bitty-Buddies/bitty-buddies > Settings > Secrets and variables > Actions > New repository secret:
#   WIN_CSC_LINK          = paste (the base64 from your clipboard)
#   WIN_CSC_KEY_PASSWORD  = the password you chose
$ErrorActionPreference = 'Stop'
$pw = Read-Host -AsSecureString 'Choose a password for the certificate'
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Bitty Buddies, O=Bitty Buddies, C=GB' -FriendlyName 'Bitty Buddies' `
  -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 -KeyExportPolicy Exportable -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddYears(5)
Export-PfxCertificate -Cert $cert -FilePath .\bitty-buddies-signing.pfx -Password $pw | Out-Null
Export-Certificate -Cert $cert -FilePath .\bitty-buddies-signing.cer | Out-Null
Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)"
[Convert]::ToBase64String([IO.File]::ReadAllBytes((Resolve-Path .\bitty-buddies-signing.pfx))) | Set-Clipboard
Write-Host "Done. The base64 is on your clipboard: paste it into the WIN_CSC_LINK secret, and put your password in WIN_CSC_KEY_PASSWORD."
