document.addEventListener("DOMContentLoaded", function () {
    if (!("speechSynthesis" in window)) {
        console.log("Text-to-speech not supported in this browser.");
        return;
    }

    var synth = window.speechSynthesis;
    var speaking = false;
    var paused = false;
    var queue = [];
    var currentIndex = 0;
    var currentMode = localStorage.getItem("tts_lang_mode") || "zh"; // "zh" | "en" | "bi"

    // Build floating TTS control bar
    var container = document.createElement("div");
    container.id = "tts-Widget";
    container.innerHTML =
        '<button id="tts-button" title="Listen to this page">' +
        '  <span class="tts-icon">🔊</span> <span class="tts-text">Listen</span>' +
        "</button>" +
        '<select id="tts-mode-select" title="Select TTS Language Mode / 选择语音朗读语言">' +
        '  <option value="zh">🇨🇳 中文导读</option>' +
        '  <option value="en">🇬🇧 English</option>' +
        '  <option value="bi">🌐 双语朗读</option>' +
        "</select>" +
        '<button id="tts-stop-button" title="Stop / 停止" style="display:none;">⏹</button>';
    document.body.appendChild(container);

    var btn = document.getElementById("tts-button");
    var modeSelect = document.getElementById("tts-mode-select");
    var stopBtn = document.getElementById("tts-stop-button");
    modeSelect.value = currentMode;

    modeSelect.addEventListener("change", function () {
        currentMode = modeSelect.value;
        localStorage.setItem("tts_lang_mode", currentMode);
        if (speaking) {
            stopSpeech();
            startSpeech();
        }
    });

    btn.addEventListener("click", function () {
        if (speaking) {
            if (paused) {
                synth.resume();
                paused = false;
                updateButtonState("playing");
            } else {
                synth.pause();
                paused = true;
                updateButtonState("paused");
            }
        } else {
            startSpeech();
        }
    });

    stopBtn.addEventListener("click", function () {
        stopSpeech();
    });

    function startSpeech() {
        var content = document.querySelector(".md-content__inner");
        if (!content) return;

        queue = buildSegments(content, currentMode);
        if (queue.length === 0) return;

        currentIndex = 0;
        speaking = true;
        paused = false;
        updateButtonState("playing");
        speakNext();
    }

    function stopSpeech() {
        synth.cancel();
        speaking = false;
        paused = false;
        queue = [];
        currentIndex = 0;
        updateButtonState("stopped");
    }

    function buildSegments(element, mode) {
        var clone = element.cloneNode(true);

        // Convert <br> tags to newline characters before extracting innerText so bilingual pairs split cleanly
        clone.querySelectorAll("br").forEach(function (br) {
            br.replaceWith("\n");
        });

        // Strip code blocks, LaTeX math formulas, diagrams, icons, copy buttons, and navigation anchors
        var selectorsToRemove = [
            "pre",
            "code",
            ".highlight",
            ".mermaid",
            ".arithmatex",
            ".katex",
            ".katex-mathml",
            ".katex-html",
            ".MathJax",
            ".twemoji",
            ".icon",
            ".fa",
            ".fas",
            ".far",
            ".fab",
            ".headerlink",
            ".md-clipboard",
            "script",
            "style"
        ];
        clone.querySelectorAll(selectorsToRemove.join(",")).forEach(function (el) {
            el.remove();
        });

        var rawLines = clone.innerText.split(/\r?\n/);
        var emojiRegex =
            /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{2300}-\u{23FF}]/gu;

        var segments = [];
        rawLines.forEach(function (line) {
            // Strip inline LaTeX $...$ if not yet rendered and clean table pipes
            var cleaned = line
                .replace(/\$\$[\s\S]*?\$\$/g, "")
                .replace(/\$[^$\n]+\$/g, "")
                .replace(emojiRegex, "")
                .replace(/\|/g, " ")
                .trim();
            if (!cleaned || cleaned.length < 2) return;

            var cjkCount = (cleaned.match(/[\u4e00-\u9fa5]/g) || []).length;
            var latinCount = (cleaned.match(/[a-zA-Z]/g) || []).length;
            var isChinese = cjkCount >= 2 && cjkCount * 3 >= latinCount;

            if (mode === "zh") {
                if (isChinese) {
                    segments.push({ text: cleaned, lang: "zh-CN" });
                }
            } else if (mode === "en") {
                if (!isChinese && latinCount > 3) {
                    segments.push({ text: cleaned, lang: "en-US" });
                }
            } else {
                segments.push({
                    text: cleaned,
                    lang: isChinese ? "zh-CN" : "en-US"
                });
            }
        });

        return segments;
    }

    function speakNext() {
        if (!speaking || currentIndex >= queue.length) {
            stopSpeech();
            return;
        }

        var item = queue[currentIndex];
        var utterance = new SpeechSynthesisUtterance(item.text);
        utterance.lang = item.lang;
        utterance.rate = 1.05;

        utterance.onend = function () {
            if (!speaking) return;
            currentIndex++;
            speakNext();
        };

        utterance.onerror = function () {
            if (!speaking) return;
            currentIndex++;
            speakNext();
        };

        synth.speak(utterance);
    }

    function updateButtonState(state) {
        if (state === "playing") {
            btn.innerHTML = '<span class="tts-icon">⏸</span> <span class="tts-text">Pause</span>';
            btn.classList.add("tts-playing");
            stopBtn.style.display = "inline-flex";
        } else if (state === "paused") {
            btn.innerHTML = '<span class="tts-icon">▶</span> <span class="tts-text">Resume</span>';
            btn.classList.remove("tts-playing");
            stopBtn.style.display = "inline-flex";
        } else {
            btn.innerHTML = '<span class="tts-icon">🔊</span> <span class="tts-text">Listen</span>';
            btn.classList.remove("tts-playing");
            stopBtn.style.display = "none";
        }
    }

    var pushState = history.pushState;
    history.pushState = function () {
        pushState.apply(history, arguments);
        stopSpeech();
    };

    window.addEventListener("popstate", function () {
        stopSpeech();
    });
});
