(function () {
  var el = document.currentScript;
  if (!el) return;
  var param = el.getAttribute("data-param");
  var id = el.getAttribute("data-id");
  if (!param || !id) return;
  var q = new URLSearchParams(window.location.search || "");
  q.set(param, id);
  window.location.replace("../?" + q.toString());
})();
