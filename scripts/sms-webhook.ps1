# Connects the SMS gateway phone to Dastarkhawan: every SMS the phone receives is sent to the
# "sms-in" Edge Function. Run once, after the function is deployed (see supabase/SMS_GATEWAY_SETUP.md).
#
#   powershell -ExecutionPolicy Bypass -File scripts\sms-webhook.ps1
#
# It asks for the username and password shown in the gateway app (Home tab → Cloud server).
# Nothing is saved; the password is only sent to api.sms-gate.app.

$FunctionUrl = 'https://qaxpdpgqiigzvpvfxxeo.supabase.co/functions/v1/sms-in'

$User = Read-Host 'Gateway username'
$Secure = Read-Host 'Gateway password' -AsSecureString
$Password = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
  [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure))
$Auth = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${User}:${Password}"))
$Headers = @{ Authorization = "Basic $Auth" }
$Api = 'https://api.sms-gate.app/3rdparty/v1/webhooks'

# Remove an old Dastarkhawan webhook first, so SMS aren't handled twice.
$existing = Invoke-RestMethod -Method Get -Uri $Api -Headers $Headers
foreach ($w in @($existing)) {
  if ($w.url -eq $FunctionUrl) {
    Invoke-RestMethod -Method Delete -Uri "$Api/$($w.id)" -Headers $Headers | Out-Null
  }
}

$body = @{ url = $FunctionUrl; event = 'sms:received' } | ConvertTo-Json
$result = Invoke-RestMethod -Method Post -Uri $Api -Headers $Headers -ContentType 'application/json' -Body $body
Write-Host "Connected. Webhook id: $($result.id)"
Write-Host 'Now send "KHANA <area>" from another phone to the gateway phone''s number.'
