// Protección anti-clickjacking (refuerzo; el servidor también envía X-Frame-Options / frame-ancestors).
(function () {
  try {
    if (window.top !== window.self) {
      document.documentElement.style.display = 'none';
      window.top.location = window.self.location;
    }
  } catch (e) {
    document.documentElement.style.display = 'none';
  }
})();
