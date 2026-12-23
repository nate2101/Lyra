/* Sign-in and local demo profile creation. */
(function () {
  'use strict';

  const A = window.Aurelia;
  const activeSession = A.readSession();
  if (activeSession && activeSession.email) {
    window.location.replace('app.html');
    return;
  }

  A.hydrateIcons(document);

  document.querySelectorAll('[data-year]').forEach(function (node) {
    node.textContent = new Date().getFullYear();
  });

  const tabs = Array.from(document.querySelectorAll('.auth-tab'));
  const panels = Array.from(document.querySelectorAll('[data-auth-panel]'));
  const signinForm = document.getElementById('signinForm');
  const signupForm = document.getElementById('signupForm');
  const signinSubmit = document.getElementById('signinSubmit');
  const signupSubmit = document.getElementById('signupSubmit');
  const demoLogin = document.getElementById('demoLogin');
  const signupPassword = document.getElementById('signupPassword');
  const passwordMeter = document.getElementById('passwordMeter');

  function setMode(mode, focus) {
    const target = mode === 'signup' ? 'signup' : 'signin';
    tabs.forEach(function (tab) {
      const active = tab.dataset.authMode === target;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.forEach(function (panel) {
      const active = panel.dataset.authPanel === target;
      panel.hidden = !active;
    });
    try {
      const url = new URL(window.location.href);
      if (target === 'signup') url.searchParams.set('mode', 'signup');
      else url.searchParams.delete('mode');
      history.replaceState({}, '', url.pathname + (url.search || '') + url.hash);
    } catch (error) { /* file URLs can be finicky; mode still works. */ }

    if (focus) {
      const input = document.querySelector((target === 'signup' ? '#signupForm' : '#signinForm') + ' input');
      if (input) window.setTimeout(function () { input.focus(); }, 40);
    }
  }

  const initialMode = new URLSearchParams(window.location.search).get('mode');
  setMode(initialMode === 'signup' ? 'signup' : 'signin', false);

  document.querySelectorAll('[data-auth-mode]').forEach(function (button) {
    button.addEventListener('click', function () {
      setMode(button.dataset.authMode, true);
    });
  });

  tabs.forEach(function (tab, index) {
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const nextIndex = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[nextIndex].focus();
      setMode(tabs[nextIndex].dataset.authMode, false);
    });
  });

  /* Password visibility */
  document.querySelectorAll('[data-password-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      button.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      button.innerHTML = A.icon(showing ? 'eye' : 'eye-off', 17);
      input.focus();
    });
  });

  function fieldWrap(form, name) {
    return form.querySelector('[data-field="' + name + '"]');
  }

  function clearError(form, name) {
    const wrap = fieldWrap(form, name);
    if (!wrap) return;
    wrap.classList.remove('has-error');
    const error = wrap.querySelector('[data-error]');
    if (error) error.textContent = '';
  }

  function clearAllErrors(form) {
    form.querySelectorAll('[data-field]').forEach(function (wrap) {
      wrap.classList.remove('has-error');
      const error = wrap.querySelector('[data-error]');
      if (error) error.textContent = '';
    });
  }

  function setError(form, name, message) {
    const wrap = fieldWrap(form, name);
    if (!wrap) return;
    const firstError = !form.querySelector('[data-field].has-error');
    wrap.classList.add('has-error');
    const error = wrap.querySelector('[data-error]');
    if (error) {
      error.innerHTML = A.icon('circle-alert', 13) + '<span>' + A.escapeHTML(message) + '</span>';
    }
    const input = wrap.querySelector('input');
    if (input && firstError) input.focus();
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
  }

  function setLoading(button, loading, text) {
    if (!button) return;
    const label = button.querySelector('[data-button-label]');
    if (!label) return;
    if (loading) {
      if (!label.dataset.original) label.dataset.original = label.textContent;
      button.disabled = true;
      label.textContent = text || 'One moment…';
      const arrow = button.querySelector('.icon--arrow');
      if (arrow) arrow.classList.add('hidden');
      if (!button.querySelector('.spinner')) {
        const spinner = document.createElement('span');
        spinner.className = 'spinner';
        button.appendChild(spinner);
      }
    } else {
      button.disabled = false;
      label.textContent = label.dataset.original || label.textContent;
      const arrow = button.querySelector('.icon--arrow');
      if (arrow) arrow.classList.remove('hidden');
      const spinner = button.querySelector('.spinner');
      if (spinner) spinner.remove();
    }
  }

  function finishSignin(name, email, remember) {
    A.writeSession({
      name: name,
      email: email,
      signedInAt: new Date().toISOString()
    }, remember);
    window.setTimeout(function () {
      window.location.href = 'app.html?welcome=back';
    }, 560);
  }

  /* Demo access */
  if (demoLogin) {
    demoLogin.addEventListener('click', function () {
      clearAllErrors(signinForm);
      setLoading(demoLogin, true, 'Opening your demo…');
      A.writeSession({
        name: A.DEMO.name,
        email: A.DEMO.email,
        signedInAt: new Date().toISOString()
      }, true);
      window.setTimeout(function () {
        window.location.href = 'app.html?welcome=1';
      }, 480);
    });
  }

  /* Sign in */
  if (signinForm) {
    signinForm.addEventListener('submit', function (event) {
      event.preventDefault();
      clearAllErrors(signinForm);

      const email = signinForm.elements.email.value.trim().toLowerCase();
      const password = signinForm.elements.password.value;
      const remember = signinForm.elements.remember.checked;
      let valid = true;

      if (!email) {
        setError(signinForm, 'email', 'Enter the email address for your account.');
        valid = false;
      } else if (!validEmail(email)) {
        setError(signinForm, 'email', 'That email address doesn’t look quite right.');
        valid = false;
      }

      if (!password) {
        setError(signinForm, 'password', 'Enter your password.');
        valid = false;
      }

      if (!valid) return;

      const profile = A.read(A.KEYS.profile, null);
      let name = null;

      if (email === A.DEMO.email && password === A.DEMO.password) {
        name = A.DEMO.name;
      } else if (
        profile &&
        profile.email &&
        profile.email.toLowerCase() === email &&
        profile.passwordHash === A.hashPassword(email, password)
      ) {
        name = profile.name;
      }

      if (!name) {
        const emailMatches = email === A.DEMO.email || (profile && profile.email && profile.email.toLowerCase() === email);
        setError(
          signinForm,
          'password',
          emailMatches
            ? 'That password doesn’t match. Try the demo access below or open a new profile.'
            : 'We couldn’t find that profile in this browser. Try the demo access below or open an account.'
        );
        return;
      }

      setLoading(signinSubmit, true, 'Signing you in…');
      finishSignin(name, email, remember);
    });

    signinForm.querySelectorAll('input').forEach(function (input) {
      input.addEventListener('input', function () {
        const wrap = input.closest('[data-field]');
        if (wrap) clearError(signinForm, wrap.dataset.field);
      });
    });

    document.querySelectorAll('[data-forgot]').forEach(function (button) {
      button.addEventListener('click', function () {
        signinForm.elements.email.value = A.DEMO.email;
        signinForm.elements.password.value = A.DEMO.password;
        clearAllErrors(signinForm);
        A.toast('Demo credentials filled in for you.', 'info');
        signinForm.elements.password.focus();
      });
    });
  }

  /* Sign-up password strength */
  function passwordScore(value) {
    let score = 0;
    if (value.length >= 8) score += 1;
    if (value.length >= 12) score += 1;
    if (/[a-zA-Z]/.test(value) && /\d/.test(value)) score += 1;
    if (/[^a-zA-Z0-9]/.test(value)) score += 1;
    return Math.min(score, 4);
  }

  function updateMeter() {
    if (!passwordMeter || !signupPassword) return;
    const score = passwordScore(signupPassword.value);
    passwordMeter.dataset.score = String(score);
    passwordMeter.querySelectorAll('span').forEach(function (bar, index) {
      bar.classList.toggle('is-on', index < score);
    });
  }

  if (signupPassword) {
    signupPassword.addEventListener('input', updateMeter);
    updateMeter();
  }

  /* Sign up */
  if (signupForm) {
    signupForm.querySelectorAll('input').forEach(function (input) {
      input.addEventListener('input', function () {
        const wrap = input.closest('[data-field]');
        if (wrap) clearError(signupForm, wrap.dataset.field);
      });
      input.addEventListener('change', function () {
        const wrap = input.closest('[data-field]');
        if (wrap) clearError(signupForm, wrap.dataset.field);
      });
    });

    signupForm.addEventListener('submit', function (event) {
      event.preventDefault();
      clearAllErrors(signupForm);

      const name = signupForm.elements.name.value.trim().replace(/\s+/g, ' ');
      const email = signupForm.elements.email.value.trim().toLowerCase();
      const password = signupForm.elements.password.value;
      const terms = signupForm.elements.terms.checked;
      let valid = true;

      if (name.length < 2) {
        setError(signupForm, 'name', 'Enter your full name.');
        valid = false;
      }

      if (!email) {
        setError(signupForm, 'email', 'Enter an email address for your demo profile.');
        valid = false;
      } else if (!validEmail(email)) {
        setError(signupForm, 'email', 'That email address doesn’t look quite right.');
        valid = false;
      } else if (email === A.DEMO.email) {
        setError(signupForm, 'email', 'That address is reserved for the demo. Use another email.');
        valid = false;
      } else {
        const existing = A.read(A.KEYS.profile, null);
        if (existing && existing.email && existing.email.toLowerCase() === email) {
          setError(signupForm, 'email', 'A local profile already exists for this email. Sign in instead.');
          valid = false;
        }
      }

      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
        setError(signupForm, 'password', 'Use at least 8 characters, including a letter and a number.');
        valid = false;
      }

      if (!terms) {
        setError(signupForm, 'terms', 'Confirm the demo terms to continue.');
        valid = false;
      }

      if (!valid) return;

      const profile = {
        name: name,
        email: email,
        passwordHash: A.hashPassword(email, password),
        createdAt: new Date().toISOString()
      };

      A.write(A.KEYS.profile, profile);
      A.writeSession({
        name: profile.name,
        email: profile.email,
        signedInAt: new Date().toISOString()
      }, true);

      setLoading(signupSubmit, true, 'Building your dashboard…');
      window.setTimeout(function () {
        window.location.href = 'app.html?welcome=1';
      }, 650);
    });
  }
})();
