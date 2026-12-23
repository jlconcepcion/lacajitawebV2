(function () {
  var path = window.location.pathname || "";
  var m = path.match(/\/s\/(series|ch|content)-([a-zA-Z0-9_-]+)\.html$/i);
  if (m) {
    var kind = m[1].toLowerCase();
    var id = m[2];
    var q = new URLSearchParams(window.location.search || "");
    q.set(kind, id);
    var rootPath = path.replace(/\/s\/[^/]+$/, "/");
    window.location.replace(rootPath + "?" + q.toString());
  }
})();
