// OneInsure Business Profiling Dashboard
// core/auth.js
// Employee-ID + OTP login. The server owns the session (httpOnly cookie); this file only
// drives the form. Endpoints: api/auth/{send-otp,verify-otp,me,logout}.

const AUTH = { me: 'api/auth/me', send: 'api/auth/send-otp', verify: 'api/auth/verify-otp', logout: 'api/auth/logout' };
const RESEND_SECONDS = 30;

let authResolve = null, otpSent = false, resendTimer = null;

async function authPost(url, body) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  } catch { throw new Error('Server unreachable. Check your connection.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status}).`);
  return j;
}

/** Resolves with { employeeId } once signed in; shows the login screen if there is no session. */
async function ensureSession() {
  try {
    const r = await fetch(AUTH.me, { cache: 'no-store' });
    if (r.ok) return r.json();
  } catch { /* fall through to the login screen; it reports connectivity on submit */ }
  return showLogin();
}

function showLogin(note) {
  document.body.classList.add('locked');
  document.getElementById('login').hidden = false;
  setOtpStep(false);
  loginMsg(note || '', note ? 'err' : '');
  document.getElementById('empId').focus();
  return new Promise(res => { authResolve = res; });
}

function loginMsg(t, cls) { const m = document.getElementById('loginMsg'); m.textContent = t; m.className = 'login-msg ' + (cls || ''); }

function setOtpStep(on) {
  otpSent = on;
  document.getElementById('otpBlock').hidden = !on;
  document.getElementById('empId').readOnly = on;
  document.getElementById('loginGo').textContent = on ? 'Verify & sign in' : 'Send OTP';
  document.getElementById('otp').value = '';
  if (on) { startResendCooldown(); document.getElementById('otp').focus(); }
  else clearInterval(resendTimer);
}

function startResendCooldown() {
  const b = document.getElementById('resendBtn');
  let left = RESEND_SECONDS;
  clearInterval(resendTimer);
  const tick = () => { b.disabled = left > 0; b.textContent = left > 0 ? `Resend OTP (${left}s)` : 'Resend OTP'; left--; if (left < -1) clearInterval(resendTimer); };
  tick(); resendTimer = setInterval(tick, 1000);
}

async function requestOtp(isResend) {
  const id = document.getElementById('empId').value.trim();
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(id)) throw new Error('Enter a valid employee ID.');
  await authPost(AUTH.send, { employeeId: id });
  setOtpStep(true);
  loginMsg(isResend ? 'A new OTP has been sent.' : 'OTP sent. Enter it below.', 'ok');
}

function wireLogin() {
  const go = document.getElementById('loginGo');
  const busy = async fn => {
    go.disabled = true;
    try { await fn(); } catch (e) { loginMsg(e.message, 'err'); } finally { go.disabled = false; }
  };
  document.getElementById('loginForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(async () => {
      if (!otpSent) return requestOtp(false);
      const otp = document.getElementById('otp').value.trim();
      if (!/^\d{4,8}$/.test(otp)) throw new Error('Enter the numeric OTP.');
      const r = await authPost(AUTH.verify, { employeeId: document.getElementById('empId').value.trim(), otp });
      document.getElementById('login').hidden = true;
      document.getElementById('otp').value = '';
      loginMsg('');
      if (authResolve) { authResolve(r); authResolve = null; }
    });
  });
  document.getElementById('resendBtn').addEventListener('click', () => busy(() => requestOtp(true)));
  document.getElementById('changeIdBtn').addEventListener('click', () => { setOtpStep(false); loginMsg(''); document.getElementById('empId').focus(); });
  document.getElementById('otp').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, ''); });
}

async function logout() {
  try { await authPost(AUTH.logout); } catch { /* cookie expires on its own */ }
  location.reload();
}

function showWhoami(s) {
  if (!s || s.authEnabled === false) return;
  document.getElementById('whoamiId').textContent = s.employeeId;
  document.getElementById('whoami').hidden = false;
}
