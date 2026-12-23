/* Public landing page interactions. */
(function () {
  'use strict';

  const A = window.Aurelia;
  A.hydrateIcons(document);

  document.querySelectorAll('[data-year]').forEach(function (node) {
    node.textContent = new Date().getFullYear();
  });

  /* Sticky header state */
  const header = document.getElementById('siteHeader');
  function updateHeader() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 10);
  }
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  /* Mobile navigation */
  const menuToggle = document.querySelector('[data-site-menu]');
  const mobileNav = document.querySelector('[data-mobile-nav]');

  function setMenu(open) {
    if (!menuToggle || !mobileNav) return;
    mobileNav.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menuToggle.innerHTML = A.icon(open ? 'x' : 'menu', 20);
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', function (event) {
      event.stopPropagation();
      setMenu(!mobileNav.classList.contains('is-open'));
    });

    mobileNav.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });

    document.addEventListener('click', function (event) {
      if (!mobileNav.classList.contains('is-open')) return;
      if (!event.target.closest('.site-header')) setMenu(false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && mobileNav.classList.contains('is-open')) {
        setMenu(false);
        menuToggle.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 900) setMenu(false);
    });
  }

  /* Newsletter */
  const newsletter = document.getElementById('newsletterForm');
  if (newsletter) {
    newsletter.addEventListener('submit', function (event) {
      event.preventDefault();
      const input = newsletter.querySelector('input[type="email"]');
      const value = (input.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        A.toast('Please enter a valid email address.', 'error');
        input.focus();
        return;
      }
      input.value = '';
      A.toast("You're on the list. A little money wisdom, coming right up.");
    });
  }

  /* Support card on the FAQ */
  document.querySelectorAll('[data-demo-support]').forEach(function (button) {
    button.addEventListener('click', function () {
      A.toast('This is a self-contained demo, so live chat is not connected.', 'info');
    });
  });

  /* Gentle reveal for elements opting in */
  const revealables = document.querySelectorAll('[data-reveal]');
  if (revealables.length) {
    if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      revealables.forEach(function (node) { observer.observe(node); });
    } else {
      revealables.forEach(function (node) { node.classList.add('is-visible'); });
    }
  }
})();
