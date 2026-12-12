(function () {
  "use strict";
  var copy = document.querySelector("[data-copy-link]");
  if (copy) {
    copy.addEventListener("click", function () {
      var done = function (text) {
        copy.textContent = text;
        setTimeout(function () {
          copy.textContent = "Copy link";
        }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(window.location.href).then(
          function () {
            done("Copied");
          },
          function () {
            done("Copy failed");
          }
        );
      } else {
        done("Copy from the address bar");
      }
    });
  }
  var print = document.querySelector("[data-print]");
  if (print) {
    print.addEventListener("click", function () {
      window.print();
    });
  }
})();
