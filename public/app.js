(function () {
  "use strict";

  var form = document.getElementById("filing-form");
  var input = document.getElementById("login");
  var button = document.getElementById("submit");
  var status = document.getElementById("form-status");
  var LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
  var STEPS = [
    "Requesting the ledgers from GitHub",
    "Counting every contribution since 1 January",
    "The chief executive is drafting the letter",
    "Legal is reviewing the risk factors",
    "Filing the report with the registrar",
  ];
  var timer = null;
  var busy = false;

  function say(kind, text) {
    status.dataset.kind = kind;
    status.textContent = text;
  }

  function startSteps() {
    var i = 0;
    say("busy", STEPS[0]);
    timer = setInterval(function () {
      i = Math.min(i + 1, STEPS.length - 1);
      say("busy", STEPS[i]);
    }, 2200);
  }

  function stop() {
    clearInterval(timer);
    busy = false;
    button.disabled = false;
    button.textContent = "File the report";
  }

  function clean(value) {
    return value
      .trim()
      .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
      .replace(/^@/, "")
      .replace(/\/.*$/, "");
  }

  function file(login) {
    if (busy) return;
    login = clean(login);
    input.value = login;
    if (!login) {
      say("error", "Enter a GitHub username to begin.");
      input.focus();
      return;
    }
    if (!LOGIN_RE.test(login)) {
      say("error", "That does not look like a GitHub username. Letters, digits and single hyphens only.");
      input.focus();
      return;
    }
    busy = true;
    button.disabled = true;
    button.textContent = "Filing";
    startSteps();

    fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: login }),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            return { res: res, body: body };
          });
      })
      .then(function (r) {
        if (r.res.ok && r.body.url) {
          clearInterval(timer);
          say("busy", r.body.reused ? "Already on file. Fetching it from the cabinet" : "Filed. Opening the report");
          window.location.assign(r.body.url);
          return;
        }
        stop();
        if (r.res.status === 429 && !r.body.message) {
          say("error", "Too many filings from this address in a short time. Please wait two minutes.");
        } else {
          say("error", r.body.message || "The filing did not go through. Please try again.");
        }
      })
      .catch(function () {
        stop();
        say("error", "The office could not be reached. Check your connection and try again.");
      });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    file(input.value);
  });

  document.querySelectorAll("[data-try]").forEach(function (el) {
    el.addEventListener("click", function () {
      file(el.getAttribute("data-try"));
    });
  });

  // Returning with the back button restores the page from cache mid-flight.
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) {
      stop();
      say("", "");
    }
  });

  // Recent filings
  var rows = document.getElementById("ledger-rows");

  function cell(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function note(text) {
    rows.textContent = "";
    var tr = document.createElement("tr");
    var td = cell("td", "empty-note", text);
    td.colSpan = 4;
    tr.appendChild(td);
    rows.appendChild(tr);
  }

  fetch("/api/ledger")
    .then(function (res) {
      if (!res.ok) throw new Error("ledger");
      return res.json();
    })
    .then(function (data) {
      var list = (data && data.filings) || [];
      if (!list.length) {
        note("Nothing on file yet. The first report is yours to file.");
        return;
      }
      rows.textContent = "";
      list.forEach(function (f) {
        var tr = document.createElement("tr");
        tr.appendChild(cell("td", "no", f.no));
        var th = cell("th");
        th.scope = "row";
        var a = cell("a", "", f.name + " Holdings");
        a.href = f.url;
        th.appendChild(a);
        th.appendChild(cell("span", "who-login", "@" + f.login));
        tr.appendChild(th);
        tr.appendChild(cell("td", "gist", f.headline));
        tr.appendChild(cell("td", "fig", Number(f.total).toLocaleString("en-US")));
        rows.appendChild(tr);
      });
    })
    .catch(function () {
      note("The register could not be read just now. Filing still works.");
    });
})();
