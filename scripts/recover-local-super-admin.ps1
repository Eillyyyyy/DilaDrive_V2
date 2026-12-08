[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
$jdk = Join-Path $env:APPDATA 'Code/User/globalStorage/pleiades.java-extension-pack-jdk/java/21/bin/java.exe'
$repo = Join-Path $env:USERPROFILE '.m2/repository/org/springframework/security/spring-security-crypto'
$crypto = Get-ChildItem $repo -Filter 'spring-security-crypto-*.jar' -File -Recurse |
    Where-Object Name -notmatch '-(sources|javadoc)\.jar$' | Select-Object -First 1
if (!(Test-Path $psql) -or !(Test-Path $jdk) -or !$crypto) {
    throw 'The local PostgreSQL client, Java 21 or Spring BCrypt library is missing.'
}
if ((Read-Host 'Type RESET to replace the invalid password for admin@gmail.com in local diladrive_v2') -cne 'RESET') {
    throw 'Recovery cancelled.'
}

$secret = Read-Host 'New Super Admin password (at least 12 characters)' -AsSecureString
$source = Join-Path ([IO.Path]::GetTempPath()) ("DilaDrivePassword-" + [guid]::NewGuid() + '.java')
try {
    $password = [Net.NetworkCredential]::new('', $secret).Password
    $bytes = [Text.Encoding]::UTF8.GetBytes($password)
    if ([string]::IsNullOrWhiteSpace($password) -or $password.Length -lt 12 -or
        $bytes.Length -gt 72 -or $password.IndexOf([char]0) -ge 0) {
        throw 'Use at least 12 characters and at most 72 UTF-8 bytes, without null characters.'
    }
    @'
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.springframework.security.crypto.bcrypt.BCrypt;
class DilaDrivePassword {
    public static void main(String[] args) throws Exception {
        byte[] password = Base64.getMimeDecoder().decode(System.in.readAllBytes());
        System.out.println(BCrypt.hashpw(new String(password, StandardCharsets.UTF_8), BCrypt.gensalt(12)));
    }
}
'@ | Set-Content -LiteralPath $source -Encoding Ascii
    $hashOutput = [Convert]::ToBase64String($bytes) | & $jdk -cp $crypto.FullName $source
    $javaResult = $LASTEXITCODE
    $hashLines = @($hashOutput | Where-Object { $_ -cmatch '^\$2[aby]\$12\$[./A-Za-z0-9]{53}$' })
    if ($javaResult -ne 0 -or $hashLines.Count -ne 1) {
        throw 'BCrypt generation failed. The database was not changed.'
    }
    $hash = $hashLines[0]
    $sql = @"
UPDATE public.account
SET password_hash = '$hash'
WHERE current_database() = 'diladrive_v2'
  AND current_user = 'diladrive_v2_owner'
  AND lower(email) = 'admin@gmail.com'
  AND role = 'SUPER_ADMIN' AND status = 'ACTIVE'
  AND password_hash !~ '^[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}$'
RETURNING 'Password reset for the active local Super Admin';
"@
    Write-Host 'Enter the PostgreSQL owner password when prompted.'
    $result = $sql | & $psql -X -W -q -At -h 127.0.0.1 -p 5432 -U diladrive_v2_owner -d diladrive_v2 -v ON_ERROR_STOP=1
    if ($LASTEXITCODE -ne 0) { throw 'The PostgreSQL update failed.' }
    if ($result -notcontains 'Password reset for the active local Super Admin') {
        throw 'No account changed. The account is missing, inactive, or already has a BCrypt hash.'
    }
    Write-Host 'Password restored. Use the new password to sign in as Super Admin.'
} finally {
    $secret.Dispose()
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    Remove-Variable password,hash,hashOutput,hashLines,sql -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $source) { Remove-Item -LiteralPath $source }
}
