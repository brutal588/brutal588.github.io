(function () {
  'use strict';
  var nav = document.querySelector('body.reading-page-trial .site-nav');
  if (!nav) return;
  var disclosures = Array.prototype.slice.call(nav.querySelectorAll('.reader-nav-dropdown'));
  function closeAll(except) {
    disclosures.forEach(function (details) {
      if (details !== except) details.open = false;
    });
  }
  disclosures.forEach(function (details) {
    details.addEventListener('toggle', function () {
      if (details.open) closeAll(details);
    });
  });
  document.addEventListener('click', function (event) {
    if (!nav.contains(event.target) || event.target.closest('a, .popup-trigger')) closeAll();
  });
  document.addEventListener('focusin', function (event) {
    if (!nav.contains(event.target)) closeAll();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var opened = disclosures.filter(function (details) { return details.open; });
    if (!opened.length) return;
    closeAll();
    opened[0].querySelector('summary').focus();
    event.preventDefault();
  });
}());
