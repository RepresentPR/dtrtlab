(function () {
  function clipSrc(slug) {
    return "";
  }

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  var warmedTwitch = false;

  function preconnect(href) {
    if (document.head.querySelector('link[rel="preconnect"][href="' + href + '"]')) return;
    var link = document.createElement("link");
    link.rel = "preconnect";
    link.href = href;
    link.crossOrigin = "anonymous";
    document.head.appendChild(link);
  }

  function warmTwitch() {
    warmedTwitch = true;
  }

  function warmYouTube() {
    preconnect("https://www.youtube-nocookie.com");
  }

  function initTrailer() {
    var button = document.getElementById("trailer-play");
    if (!button) return;
    button.addEventListener("pointerover", warmYouTube);
    button.addEventListener("pointerdown", warmYouTube);
    button.addEventListener("focus", warmYouTube);
    button.addEventListener("click", function () {
      var id = button.getAttribute("data-video") || "";
      if (!/^[A-Za-z0-9_-]{6,}$/.test(id)) return;
      var frame = button.parentNode;
      var iframe = document.createElement("iframe");
      iframe.src =
        "https://www.youtube-nocookie.com/embed/" +
        id +
        "?autoplay=1&rel=0&modestbranding=1";
      iframe.title = "DTRTC: The Cursed Queue — Halloween trailer";
      iframe.allow =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      frame.replaceChild(iframe, button);
    });
  }

  function facadeButton(clip, index) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "clip-facade";
    if (clip.thumb) {
      var img = document.createElement("img");
      var small = String(clip.thumb).replace(/\.webp(\?.*)?$/, "-320.webp$1");
      img.src = clip.thumb;
      img.srcset = small + " 320w, " + clip.thumb + " 640w";
      img.sizes = "(max-width: 640px) 100vw, (max-width: 900px) 50vw, 360px";
      img.width = 640;
      img.height = 360;
      img.alt = "";
      img.decoding = "async";
      img.loading = index < 3 ? "eager" : "lazy";
      if (index >= 3) img.setAttribute("fetchpriority", "low");
      img.addEventListener("error", function () {
        if (img.parentNode) img.parentNode.removeChild(img);
      });
      button.appendChild(img);
    }
    var tone = document.createElement("span");
    tone.className = "tone";
    tone.setAttribute("aria-hidden", "true");
    var play = document.createElement("span");
    play.className = "play";
    play.setAttribute("aria-hidden", "true");
    var sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = "Play clip: " + clip.title;
    button.appendChild(tone);
    button.appendChild(play);
    button.appendChild(sr);
    return button;
  }

  function mountFacade(stage, clip, index) {
    stage.innerHTML = "";
    stage.appendChild(facadeButton(clip, index));
  }

  function initClips() {
    var grid = document.getElementById("clip-grid");
    if (!grid) return;
    var clips = (window.DTRT_CLIPS || []).filter(function (clip) {
      return clip && clip.slug && clip.title;
    });
    if (!clips.length) {
      grid.innerHTML = "<p>No clips listed yet. Add one in content/clips.js.</p>";
      return;
    }
    clips.forEach(function (clip, index) {
      var card = document.createElement("article");
      card.className = "clip-card";
      var stage = document.createElement("div");
      stage.className = "clip-stage";
      mountFacade(stage, clip, index);
      var evidence = document.createElement("div");
      evidence.className = "evidence";
      var stamp = document.createElement("p");
      stamp.className = "exhibit-stamp";
      stamp.textContent = "Exhibit " + pad(index + 1);
      var mark = document.createElement("p");
      mark.className = "t-stamp";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "T+ 23:41:07";
      evidence.appendChild(stamp);
      evidence.appendChild(mark);
      var title = document.createElement("h3");
      title.textContent = clip.title;
      card.appendChild(stage);
      card.appendChild(evidence);
      card.appendChild(title);
      grid.appendChild(card);
    });

    grid.addEventListener("pointerover", warmTwitch, { passive: true });
    grid.addEventListener("pointerdown", warmTwitch, { passive: true });
    grid.addEventListener("focusin", warmTwitch);

    grid.addEventListener("click", function (event) {
      var button = event.target.closest ? event.target.closest(".clip-facade") : null;
      if (!button || !grid.contains(button)) return;
      warmTwitch();
      var stage = button.parentNode;
      var card = stage.parentNode;
      var index = Array.prototype.indexOf.call(grid.children, card);
      var clip = clips[index];
      if (!clip) return;
      grid.querySelectorAll(".clip-stage").forEach(function (other, otherIndex) {
        if (other === stage) return;
        if (other.querySelector("iframe")) mountFacade(other, clips[otherIndex], otherIndex);
      });
      return;
    });
  }

  function initLive() {
    var slot = document.getElementById("twitch-slot");
    if (slot) slot.remove();
    var frame = document.getElementById("live-frame");
    if (frame) frame.remove();
  }

  function onFirstInteraction() {
    warmTwitch();
    document.removeEventListener("pointerdown", onFirstInteraction);
    document.removeEventListener("keydown", onFirstInteraction);
    document.removeEventListener("touchstart", onFirstInteraction);
  }
  document.addEventListener("pointerdown", onFirstInteraction, { passive: true });
  document.addEventListener("keydown", onFirstInteraction);
  document.addEventListener("touchstart", onFirstInteraction, { passive: true });

  initTrailer();
  initClips();
  initLive();
})();
