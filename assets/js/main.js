/* =========================================================
   Twintail Launcher site interactions
   No dependencies. Every block checks that its markup exists,
   so the same file serves index, privacy and 404 pages.
   ========================================================= */
(function () {
	"use strict";

	var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
	var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
	var root = document.documentElement;
	var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	var finePointer = window.matchMedia("(pointer: fine)").matches;
	var coarse = !finePointer;
	var liveStatus = $("#live-status");
	var BACKTICK = String.fromCharCode(96);

	root.classList.add("js");

	var announce = function (text) {
		if (!liveStatus) return;
		liveStatus.textContent = "";
		setTimeout(function () { liveStatus.textContent = text; }, 30);
	};

	/* ---- shared animation loop: one rAF for everything, stops when idle or hidden ---- */
	var loop = (function () {
		var tasks = new Set();
		var id = 0;
		var frame = function (t) {
			id = 0;
			tasks.forEach(function (fn) { fn(t); });
			if (tasks.size && !document.hidden) id = requestAnimationFrame(frame);
		};
		var kick = function () { if (!id && tasks.size && !document.hidden) id = requestAnimationFrame(frame); };
		return {
			add: function (fn) { tasks.add(fn); kick(); },
			remove: function (fn) { tasks.delete(fn); },
			kick: kick
		};
	})();
	document.addEventListener("visibilitychange", function () {
		root.classList.toggle("page-hidden", document.hidden);
		loop.kick();
	});

	/* ---- pause CSS loops in sections that are off-screen ---- */
	if ("IntersectionObserver" in window) {
		var liveIO = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) { e.target.classList.toggle("is-live", e.isIntersecting); });
		}, { rootMargin: "120px 0px" });
		$$("[data-live]").forEach(function (el) { liveIO.observe(el); });
	} else {
		$$("[data-live]").forEach(function (el) { el.classList.add("is-live"); });
	}

	/* ---- nav state + scroll progress (progress is CSS-only where supported) ---- */
	var nav = $(".nav");
	var progress = $(".scroll-progress");
	var cssProgress = window.CSS && CSS.supports && CSS.supports("animation-timeline: scroll()") && !reduceMotion;
	var scrollQueued = false;
	if (nav && nav.classList.contains("scrolled")) nav.dataset.static = "1";
	var onScroll = function () {
		scrollQueued = false;
		var y = window.scrollY;
		if (nav && !nav.dataset.static) nav.classList.toggle("scrolled", y > 12);
		if (progress && !cssProgress) {
			var max = root.scrollHeight - root.clientHeight;
			progress.style.transform = "scaleX(" + (max > 0 ? y / max : 0) + ")";
		}
	};
	onScroll();
	window.addEventListener("scroll", function () {
		if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(onScroll); }
	}, { passive: true });

	/* ---- current section highlight in the nav ---- */
	var navLinks = $$('.nav-links a.link[href^="#"]');
	if (navLinks.length && "IntersectionObserver" in window) {
		var byId = {};
		navLinks.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
		var sectionIO = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				var link = byId[e.target.id];
				if (link && e.isIntersecting) {
					navLinks.forEach(function (a) { a.classList.toggle("is-current", a === link); });
				}
			});
		}, { rootMargin: "-45% 0px -50% 0px" });
		Object.keys(byId).forEach(function (id) { var s = document.getElementById(id); if (s) sectionIO.observe(s); });
	}

	/* ---- mobile menu ---- */
	var toggle = $(".nav-toggle");
	var menu = $("#mobile-menu");
	if (toggle && menu) {
		var setMenu = function (open, focusToggle) {
			menu.classList.toggle("open", open);
			toggle.setAttribute("aria-expanded", String(open));
			if (open) {
				var first = $("a", menu);
				if (first) setTimeout(function () { first.focus(); }, 50);
			} else if (focusToggle) {
				toggle.focus();
			}
		};
		toggle.addEventListener("click", function () { setMenu(!menu.classList.contains("open")); });
		$$("a", menu).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
		document.addEventListener("keydown", function (e) {
			if (e.key === "Escape" && menu.classList.contains("open")) setMenu(false, true);
		});
		window.addEventListener("resize", function () {
			if (window.innerWidth > 900 && menu.classList.contains("open")) setMenu(false);
		});
	}

	/* ---- platform-aware download button ---- */
	var detectOS = function () {
		var ua = navigator.userAgent || "";
		var uad = navigator.userAgentData;
		var hint = ((uad && uad.platform) || "").toLowerCase();
		if (/android|iphone|ipad|ipod/i.test(ua) || (uad && uad.mobile)) return "other";
		if (hint) {
			if (hint.indexOf("windows") !== -1) return "windows";
			if (hint === "linux") return "linux";
			return "other";
		}
		if (/windows/i.test(ua)) return "windows";
		if (/macintosh|mac os x|cros/i.test(ua)) return "other";
		if (/linux|x11|freebsd/i.test(ua)) return "linux";
		return "other";
	};
	var os = detectOS();
	var mainBtn = $("#downloadMainBtn");
	if (mainBtn) {
		var label = $(".dl-label", mainBtn);
		if (os === "windows") {
			// Windows is distributed via winget only, so send people to the command.
			if (label) label.textContent = "Download for Windows";
		} else if (os === "linux") {
			mainBtn.href = "https://flathub.org/apps/app.twintaillauncher.ttl";
			mainBtn.target = "_blank";
			mainBtn.rel = "noopener";
			if (label) label.textContent = "Download for Linux";
		}
	}

	/* ---- download tabs (WAI-ARIA tabs pattern, automatic activation) ---- */
	var tabs = $$('.tabs [role="tab"]');
	var tabsBar = $(".tabs");
	var indicator = null;
	var moveIndicator = function () {
		if (!indicator) return;
		var active = $('[aria-selected="true"]', tabsBar);
		if (!active) return;
		indicator.style.width = active.offsetWidth + "px";
		indicator.style.transform = "translateX(" + active.offsetLeft + "px)";
	};
	var selectTab = function (tab, focus) {
		tabs.forEach(function (t) {
			var on = t === tab;
			t.setAttribute("aria-selected", String(on));
			t.classList.toggle("active", on);
			t.tabIndex = on ? 0 : -1;
			var panel = document.getElementById(t.getAttribute("aria-controls"));
			if (panel) panel.hidden = !on;
		});
		if (focus) tab.focus();
		moveIndicator();
		var shown = document.getElementById(tab.getAttribute("aria-controls"));
		if (shown && shown.animate && !reduceMotion && tabsReady) {
			shown.animate([
				{ opacity: 0, transform: "translateY(12px)", filter: "blur(4px)" },
				{ opacity: 1, transform: "none", filter: "blur(0)" }
			], { duration: 420, easing: "cubic-bezier(.16, 1, .3, 1)" });
		}
	};
	var tabsReady = false;
	if (tabs.length) {
		indicator = document.createElement("span");
		indicator.className = "tab-indicator";
		tabsBar.appendChild(indicator);
		tabsBar.classList.add("has-indicator");
		tabs.forEach(function (tab, i) {
			tab.addEventListener("click", function () { selectTab(tab); });
			tab.addEventListener("keydown", function (e) {
				var next = null;
				if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
				else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
				else if (e.key === "Home") next = tabs[0];
				else if (e.key === "End") next = tabs[tabs.length - 1];
				if (next) { e.preventDefault(); selectTab(next, true); }
			});
		});
		if (os === "linux") selectTab($("#tab-linux") || tabs[0]);
		else moveIndicator();
		tabsReady = true;
		window.addEventListener("resize", moveIndicator);
		window.addEventListener("load", moveIndicator);
	}

	/* ---- copy-to-clipboard ---- */
	var copyText = function (text) {
		if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
		return new Promise(function (resolve, reject) {
			var ta = document.createElement("textarea");
			ta.value = text;
			ta.setAttribute("readonly", "");
			ta.style.position = "fixed";
			ta.style.opacity = "0";
			document.body.appendChild(ta);
			ta.select();
			try { if (document.execCommand("copy")) resolve(); else reject(); } catch (err) { reject(err); }
			ta.remove();
		});
	};
	$$(".copy-btn").forEach(function (btn) {
		var timer = 0;
		btn.addEventListener("click", function () {
			copyText(btn.dataset.copy || "").then(function () {
				btn.classList.add("copied");
				announce("Copied to clipboard");
				clearTimeout(timer);
				timer = setTimeout(function () { btn.classList.remove("copied"); }, 1600);
			}, function () { announce("Copy failed, select the text manually"); });
		});
	});

	/* ---- FAQ: <details> that open and close smoothly ----
	   Without JS they still work (and stay one-at-a-time via name="faq"). With JS the
	   name is dropped so closing the previous item can be animated too. */
	var faqItems = $$(".faq-item");
	if (faqItems.length && !reduceMotion && Element.prototype.animate) {
		var running = new Map();
		var setFaq = function (d, open) {
			var prev = running.get(d);
			var from = d.getBoundingClientRect().height;
			if (prev) prev.cancel();
			var summary = $("summary", d);
			var answer = $(".faq-a", d);
			if (open) {
				delete d.dataset.closing;
				d.open = true;
				var to = d.getBoundingClientRect().height;
				var a = d.animate([{ height: from + "px" }, { height: to + "px" }], { duration: 420, easing: "cubic-bezier(.16, 1, .3, 1)" });
				if (answer) answer.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 60, easing: "cubic-bezier(.16, 1, .3, 1)", fill: "backwards" });
				running.set(d, a);
				a.onfinish = function () { running.delete(d); };
			} else {
				var closed = summary.getBoundingClientRect().height + (d.offsetHeight - d.clientHeight);
				d.dataset.closing = "1";
				var c = d.animate([{ height: from + "px" }, { height: closed + "px" }], { duration: 320, easing: "cubic-bezier(.16, 1, .3, 1)" });
				running.set(d, c);
				c.onfinish = function () { d.open = false; delete d.dataset.closing; running.delete(d); };
			}
		};
		faqItems.forEach(function (d) {
			d.removeAttribute("name");
			$("summary", d).addEventListener("click", function (e) {
				e.preventDefault();
				var opening = !d.open || d.dataset.closing === "1";
				faqItems.forEach(function (other) { if (other !== d && other.open) setFaq(other, false); });
				setFaq(d, opening);
			});
		});
	}

	/* ---- lightbox (native dialog: focus trap, Esc and focus return come free) ---- */
	var lightbox = $("#lightbox");
	var shots = $$(".shot[data-full]");
	if (lightbox && shots.length && typeof lightbox.showModal === "function") {
		var lbImg = $(".lb-figure img", lightbox);
		var lbCap = $(".lb-caption", lightbox);
		var lbCount = $(".lb-count", lightbox);
		var current = 0;
		var show = function (i) {
			current = (i + shots.length) % shots.length;
			var s = shots[current];
			var thumb = $("img", s);
			lbImg.src = s.dataset.full;
			lbImg.alt = thumb ? thumb.alt : "";
			lbCap.textContent = s.dataset.caption || "";
			lbCount.textContent = (current + 1) + " / " + shots.length;
		};
		var animIn = function () {
			if (reduceMotion || !lightbox.animate) return;
			lightbox.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
			lbImg.animate([{ opacity: 0, transform: "scale(.92) translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 480, easing: "cubic-bezier(.16, 1, .3, 1)" });
		};
		var closing = false;
		var closeLb = function () {
			if (!lightbox.open || closing) return;
			if (reduceMotion || !lightbox.animate) { lightbox.close(); return; }
			closing = true;
			lbImg.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.95)" }], { duration: 220, easing: "ease-in", fill: "forwards" });
			var out = lightbox.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: "ease-in", fill: "forwards" });
			out.onfinish = function () {
				lightbox.close();
				lightbox.getAnimations().forEach(function (an) { an.cancel(); });
				lbImg.getAnimations().forEach(function (an) { an.cancel(); });
				closing = false;
			};
		};
		var slide = function (dir) {
			show(current + dir);
			if (!reduceMotion && lbImg.animate) {
				lbImg.animate([{ opacity: 0, transform: "translateX(" + (dir * 40) + "px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.16, 1, .3, 1)" });
			}
		};
		var withTransition = function (fn, thumb) {
			if (!document.startViewTransition || reduceMotion || !thumb) { fn(); animIn(); return; }
			thumb.style.viewTransitionName = "lb-shot";
			lbImg.style.viewTransitionName = "none";
			document.startViewTransition(function () {
				thumb.style.viewTransitionName = "";
				lbImg.style.viewTransitionName = "";
				fn();
			});
		};
		shots.forEach(function (s, i) {
			s.addEventListener("click", function () {
				withTransition(function () { show(i); lightbox.showModal(); }, $("img", s));
			});
		});
		$(".lb-close", lightbox).addEventListener("click", closeLb);
		$(".lb-prev", lightbox).addEventListener("click", function () { slide(-1); });
		$(".lb-next", lightbox).addEventListener("click", function () { slide(1); });
		lightbox.addEventListener("click", function (e) { if (e.target === lightbox) closeLb(); });
		lightbox.addEventListener("cancel", function (e) { e.preventDefault(); closeLb(); });
		lightbox.addEventListener("keydown", function (e) {
			if (e.key === "ArrowRight") { e.preventDefault(); slide(1); }
			if (e.key === "ArrowLeft") { e.preventDefault(); slide(-1); }
		});
		var touchX = null;
		lightbox.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") touchX = e.clientX; });
		lightbox.addEventListener("pointerup", function (e) {
			if (touchX === null) return;
			var dx = e.clientX - touchX;
			touchX = null;
			if (Math.abs(dx) > 50) slide(dx < 0 ? 1 : -1);
		});
	}

	/* ---- scroll reveal: CSS scroll-driven animations where supported, IO otherwise ---- */
	var reveals = $$(".reveal");
	var sda = window.CSS && CSS.supports && CSS.supports("animation-timeline: view()");
	if (reveals.length && !reduceMotion) {
		if (sda) {
			root.classList.add("sda");
		} else if ("IntersectionObserver" in window) {
			root.classList.add("reveal-on");
			var revealIO = new IntersectionObserver(function (entries) {
				entries.forEach(function (entry) {
					if (entry.isIntersecting) {
						entry.target.classList.add("in");
						revealIO.unobserve(entry.target);
					}
				});
			}, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
			reveals.forEach(function (el) {
				var group = el.parentElement ? Array.prototype.filter.call(el.parentElement.children, function (c) { return c.classList.contains("reveal"); }) : [];
				var idx = group.indexOf(el);
				if (idx > 0) el.style.transitionDelay = Math.min(idx * 70, 350) + "ms";
				revealIO.observe(el);
			});
			// Never leave content hidden if the observer does not fire.
			window.addEventListener("load", function () {
				setTimeout(function () {
					reveals.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in"); });
				}, 1500);
			});
		}
	}

	/* ---- footer year ---- */
	var yr = $("#year");
	if (yr) yr.textContent = String(new Date().getFullYear());

	/* ---- small fetch and cache helpers ---- */
	var readCache = function (key, maxAgeMs) {
		try {
			var cached = JSON.parse(localStorage.getItem(key) || "null");
			if (cached && Date.now() - cached.savedAt < maxAgeMs) return cached.data;
		} catch (e) {}
		return null;
	};
	var writeCache = function (key, data) {
		try { localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data: data })); } catch (e) {}
	};
	var fetchJson = function (url) {
		return fetch(url, { headers: { Accept: "application/json" } }).then(function (res) {
			if (!res.ok) throw new Error("Request failed: " + res.status);
			return res.json();
		});
	};
	var within = function (promise, ms, fallback) {
		return Promise.race([promise, new Promise(function (resolve) { setTimeout(function () { resolve(fallback); }, ms); })]);
	};

	/* ---- supported games, read from TwintailTeam/game-manifests ----
	   The list, names, versions and icons come from the same manifests the launcher
	   uses, so a game added or removed there shows up here without touching the site.
	   readManifest is the only part that knows the manifest format; everything after
	   it works on the small summary it returns. Summaries are cached for six hours,
	   and only when every manifest loaded, so one failed request never sticks. */
	var gameSource = {
		base: "https://raw.githubusercontent.com/TwintailTeam/game-manifests/main/",
		index: "repository.json",
		cacheKey: "ttl-games-v1",
		maxAge: 6 * 60 * 60 * 1000
	};
	var readManifest = function (id, data) {
		if (!data || typeof data.display_name !== "string" || !data.display_name.trim()) return null;
		var versions = Array.isArray(data.game_versions) ? data.game_versions : [];
		var latest = versions.filter(function (v) { return v && v.metadata && v.metadata.version === data.latest_version; })[0] || versions[0];
		// "GenshinImpact (Global)" -> name "GenshinImpact", region "Global"
		var parts = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(data.display_name);
		return {
			id: id,
			name: (parts ? parts[1] : data.display_name).trim(),
			region: parts ? parts[2].trim() : "",
			version: typeof data.latest_version === "string" ? data.latest_version : "",
			icon: (data.assets && data.assets.game_icon) || (latest && latest.assets && latest.assets.game_icon) || ""
		};
	};
	var fetchGames = function () {
		return fetchJson(gameSource.base + gameSource.index).then(function (repository) {
			var ids = repository && Array.isArray(repository.manifests) ? repository.manifests : [];
			return Promise.all(ids.map(function (id) {
				return fetchJson(gameSource.base + encodeURIComponent(id))
					.then(function (data) { return readManifest(id, data); })
					.catch(function () { return null; });
			}));
		}).then(function (results) {
			var list = results.filter(Boolean);
			if (list.length && list.length === results.length) writeCache(gameSource.cacheKey, list);
			return list;
		});
	};
	var loadGames = function () {
		var fresh = readCache(gameSource.cacheKey, gameSource.maxAge);
		if (fresh) return Promise.resolve(fresh);
		var stale = readCache(gameSource.cacheKey, Infinity) || [];
		return fetchGames()
			.then(function (list) { return list.length ? list : stale; })
			.catch(function () { return stale; });
	};

	var gameBadge = function (name) {
		var caps = name.match(/[A-Z0-9]/g) || [];
		return (caps.length > 1 ? caps.join("") : name).slice(0, 3).toUpperCase();
	};
	var gameCard = function (game, i) {
		var card = document.createElement("div");
		card.className = "game-card tilt is-new";
		card.setAttribute("role", "listitem");
		card.style.setProperty("--i", String(i));
		card.dataset.game = game.name;
		card.addEventListener("animationend", function (e) { if (e.animationName === "cardIn") card.classList.remove("is-new"); });
		var ico = document.createElement("span");
		ico.className = "ico";
		ico.setAttribute("aria-hidden", "true");
		ico.textContent = gameBadge(game.name);
		var meta = document.createElement("div");
		meta.className = "meta";
		var title = document.createElement("b");
		title.textContent = game.name;
		var sub = document.createElement("span");
		sub.textContent = [game.region, game.version && "v" + game.version].filter(Boolean).join(" · ");
		meta.appendChild(title);
		meta.appendChild(sub);
		card.appendChild(ico);
		card.appendChild(meta);
		return card;
	};
	// Swaps the text badge for the manifest icon once it has loaded; keeps the badge if it fails.
	var loadIcon = function (card, url) {
		if (!url) return Promise.resolve();
		return new Promise(function (resolve) {
			var img = new Image();
			img.alt = "";
			img.decoding = "async";
			img.referrerPolicy = "no-referrer";
			img.addEventListener("load", function () {
				var ico = $(".ico", card);
				ico.textContent = "";
				ico.appendChild(img);
				resolve();
			}, { once: true });
			img.addEventListener("error", function () { resolve(); }, { once: true });
			img.src = url;
		});
	};

	var gamesGrid = $(".games-grid");
	var games = gamesGrid && window.fetch ? loadGames() : Promise.resolve([]);
	// Resolves with the rendered cards (possibly none), so other parts of the page can follow the grid.
	var gameCards = games.then(function (list) {
		if (!gamesGrid) return [];
		gamesGrid.textContent = "";
		gamesGrid.removeAttribute("aria-busy");
		if (!list.length) {
			var note = document.createElement("p");
			note.className = "games-note";
			note.innerHTML = 'The game list could not be loaded right now. See the <a href="https://github.com/TwintailTeam/game-manifests" target="_blank" rel="noopener">game manifests</a> for every supported game.';
			gamesGrid.appendChild(note);
			return [];
		}
		var cards = list.map(gameCard);
		cards.forEach(function (card) { gamesGrid.appendChild(card); });
		return cards;
	});
	// Icons settle (load or fail) before the ticker copies them, capped so a slow host never holds it up.
	var iconsSettled = Promise.all([games, gameCards]).then(function (r) {
		return within(Promise.all(r[1].map(function (card, i) { return loadIcon(card, r[0][i].icon); })), 4000);
	});

	/* ---- project stats ----
	   The daily workflow writes assets/data/stats.json. The numbers in the HTML are
	   only fallbacks. */
	var compact = function (value) {
		var n = Number(value);
		if (!isFinite(n)) return null;
		if (n >= 1000000) return (n / 1000000).toFixed(n >= 10000000 ? 0 : 1).replace(/\.0$/, "") + "m";
		if (n >= 1000) return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k";
		return String(Math.round(n));
	};
	var setStat = function (name, value) {
		if (value === null || value === undefined || value === "") return;
		$$('[data-stat="' + name + '"]').forEach(function (el) { el.textContent = String(value); });
	};
	var setRelease = function (tag, iso) {
		var time = $('time[data-stat="release-date"]');
		if (tag) setStat("release-tag", tag);
		if (!time || !iso) return;
		var then = new Date(iso);
		if (isNaN(then.getTime())) return;
		time.setAttribute("datetime", iso);
		time.title = then.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
		var days = Math.floor((Date.now() - then.getTime()) / 86400000);
		if (window.Intl && Intl.RelativeTimeFormat && days >= 0) {
			var rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
			time.textContent = days < 1 ? "today" : days < 45 ? rtf.format(-days, "day") : days < 365 ? rtf.format(-Math.round(days / 30), "month") : rtf.format(-Math.round(days / 365), "year");
		} else {
			time.textContent = time.title;
		}
	};
	var gamesCounted = gameCards.then(function (cards) { setStat("supported-games", cards.length || null); });
	var projectStats = !window.fetch || !$("[data-stat]") ? Promise.resolve() : within(
		fetch("/assets/data/stats.json", { cache: "no-cache", headers: { Accept: "application/json" } })
			.then(function (res) { if (!res.ok) throw new Error("stats " + res.status); return res.json(); })
			.then(function (s) {
				setStat("github-stars", compact(s.githubStars));
				setStat("flathub-monthly", compact(s.flathubMonthlyInstalls));
				setStat("flathub-total", compact(s.flathubTotalInstalls));
			})
			.catch(function () { /* keep the fallback numbers from the HTML */ }),
		2500
	);
	var statsReady = Promise.all([projectStats, within(gamesCounted, 4000)]);

	/* ---- latest release, straight from GitHub, cached for an hour ---- */
	if (window.fetch && $('[data-stat="release-tag"]')) {
		var releaseKey = "ttl-release-v1";
		var release = readCache(releaseKey, 60 * 60 * 1000);
		(release ? Promise.resolve(release) : fetchJson("https://api.github.com/repos/TwintailTeam/TwintailLauncher/releases/latest").then(function (r) {
			var rel = { tag: r && r.tag_name, publishedAt: r && r.published_at };
			if (rel.tag) writeCache(releaseKey, rel);
			return rel;
		}))
			.then(function (rel) { setRelease(rel.tag, rel.publishedAt); })
			.catch(function () { /* keep the generic text */ });
	}

	/* ---- odometer stats: digits roll into place the first time they are seen ----
	   Built only after stats.json and the game count are in, so they roll to the real numbers. */
	var odometers = $$(".odometer");
	if (odometers.length && !reduceMotion && "IntersectionObserver" in window) {
		var buildOdometer = function (el) {
			var text = el.textContent.trim();
			el.setAttribute("aria-label", text);
			el.textContent = "";
			var wrap = document.createElement("span");
			wrap.className = "odo";
			wrap.setAttribute("aria-hidden", "true");
			text.split("").forEach(function (ch) {
				if (/\d/.test(ch)) {
					var col = document.createElement("span");
					col.className = "odo-col";
					col.dataset.digit = ch;
					for (var d = 0; d <= 9; d++) {
						var s = document.createElement("span");
						s.textContent = String(d);
						col.appendChild(s);
					}
					wrap.appendChild(col);
				} else {
					var c = document.createElement("span");
					c.className = "odo-ch";
					c.textContent = ch;
					wrap.appendChild(c);
				}
			});
			el.appendChild(wrap);
			return wrap;
		};
		var odoIO = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				if (!e.isIntersecting) return;
				odoIO.unobserve(e.target);
				statsReady.then(function () {
					var wrap = buildOdometer(e.target);
					void wrap.offsetWidth;
					$$(".odo-col", wrap).forEach(function (col, i) {
						col.style.transitionDelay = (i * 90) + "ms";
						col.style.transform = "translateY(" + (-1.2 * Number(col.dataset.digit)) + "em)";
					});
				});
			});
		}, { threshold: 0.4 });
		odometers.forEach(function (el) { odoIO.observe(el); });
	}

	/* ---- FPS badge on the mod/QoL card counts 60 -> 120 ---- */
	var fps = $("[data-fps]");
	if (fps && !reduceMotion && "IntersectionObserver" in window) {
		var fpsIO = new IntersectionObserver(function (entries) {
			if (!entries[0].isIntersecting) return;
			fpsIO.disconnect();
			var start = null;
			var step = function (t) {
				if (start === null) start = t;
				var p = Math.min((t - start) / 1800, 1);
				fps.textContent = Math.round(60 + 60 * (1 - Math.pow(1 - p, 3))) + " FPS";
				if (p >= 1) loop.remove(step);
			};
			loop.add(step);
		}, { threshold: 0.6 });
		fpsIO.observe(fps);
	}

	/* ---- game ticker built from the games grid ----
	   Every pill is its own small element with its own transform animation, all
	   started at the same moment. Small layers stay on the compositor in every
	   browser, so the rows glide without hitches (one huge sliding strip does not:
	   Firefox only pre-renders part of a very wide layer and stalls to redraw it).
	   Pills are laid out once the grid's icons have settled, so widths never
	   change while they move. */
	var ticker = $(".ticker");
	if (ticker) {
		var tickerCards = [];
		var GAP = 14, SPEED = 0.045; // px per ms
		var tickerAnims = [];
		var tickerLive = true;
		var makeTick = function (card) {
			var tick = document.createElement("span");
			tick.className = "tick";
			var icon = $(".ico img", card);
			var src = icon && icon.getAttribute("src");
			if (src) {
				var img = document.createElement("img");
				img.referrerPolicy = "no-referrer";
				img.src = src;
				img.alt = "";
				img.width = 28;
				img.height = 28;
				tick.appendChild(img);
			}
			tick.appendChild(document.createTextNode(card.dataset.game || ""));
			return tick;
		};
		var buildTicker = function () {
			tickerAnims.forEach(function (a) { a.cancel(); });
			tickerAnims = [];
			ticker.textContent = "";
			var vw = ticker.clientWidth || window.innerWidth;
			var start = document.timeline ? document.timeline.currentTime : null;
			[tickerCards, tickerCards.slice().reverse()].forEach(function (list, r) {
				var row = document.createElement("div");
				row.className = "ticker-row";
				ticker.appendChild(row);
				// lay out one copy and measure it
				var first = list.map(function (card) { var t = makeTick(card); row.appendChild(t); return t; });
				var widths = first.map(function (t) { return t.offsetWidth; });
				var L = widths.reduce(function (s, w) { return s + w + GAP; }, 0);
				var copies = Math.ceil(vw / L) + 1;
				var all = [];
				for (var c = 0; c < copies; c++) {
					var x = (r ? c - 1 : c) * L;
					list.forEach(function (card, i) {
						var t = c === 0 ? first[i] : makeTick(card);
						if (c) row.appendChild(t);
						t.style.left = x + "px";
						x += widths[i] + GAP;
						all.push(t);
					});
				}
				if (reduceMotion || !Element.prototype.animate) return;
				var duration = L / SPEED;
				all.forEach(function (t) {
					var a = t.animate(
						r ? [{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(" + L + "px, 0, 0)" }]
						  : [{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(" + (-L) + "px, 0, 0)" }],
						{ duration: duration, iterations: Infinity, easing: "linear" }
					);
					if (start !== null) a.startTime = start;
					if (!tickerLive) a.pause();
					tickerAnims.push(a);
				});
			});
		};
		var setTickerPlaying = function (on) {
			tickerLive = on;
			tickerAnims.forEach(function (a) { if (on) a.play(); else a.pause(); });
		};
		Promise.all([gameCards, iconsSettled, document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()]).then(function (r) {
			tickerCards = r[0];
			if (!tickerCards.length) return;
			buildTicker();
			var lastW = window.innerWidth, tickerResize = 0;
			window.addEventListener("resize", function () {
				if (Math.abs(window.innerWidth - lastW) < 2) return;
				lastW = window.innerWidth;
				clearTimeout(tickerResize);
				tickerResize = setTimeout(buildTicker, 200);
			});
		});
		if ("IntersectionObserver" in window) {
			new IntersectionObserver(function (entries) { setTickerPlaying(entries[0].isIntersecting); }, { rootMargin: "100px 0px" }).observe(ticker);
		}
		ticker.addEventListener("pointerenter", function () { setTickerPlaying(false); });
		ticker.addEventListener("pointerleave", function () { setTickerPlaying(true); });
	}

	/* ---- hero: scripted launcher demo (install, update, play) ---- */
	var stage = $(".hero-screen");
	var mock = $(".dl-mock");
	var hero = $(".hero");
	if (stage && mock && hero) {
		var scenes = $$(".scene", stage);
		var cursorEl = $(".demo-cursor", stage);
		var ripple = $(".demo-ripple", stage);
		var launchEl = $(".screen-launch", stage);
		var launchText = $(".launch-text", stage);
		var toasts = $$(".toast");
		var mGame = $(".dl-mock-game", mock);
		var mPct = $(".dl-mock-pct", mock);
		var mBar = $(".dl-mock-bar i", mock);
		var mSpeed = $(".dl-mock-speed", mock);
		var mLine = $(".dl-mock-spark polyline", mock);

		// load the other two screens only after the page is done, so they don't compete with the hero image
		window.addEventListener("load", function () {
			scenes.forEach(function (img) {
				if (img.dataset.src) {
					img.srcset = img.dataset.srcset || "";
					img.src = img.dataset.src;
				}
			});
		});

		var scene = function (name) { scenes.forEach(function (img) { img.classList.toggle("is-active", img.dataset.scene === name); }); };
		var cursorTo = function (x, y) {
			stage.style.setProperty("--cxp", String(x));
			stage.style.setProperty("--cyp", String(y));
			cursorEl.classList.add("on");
		};
		var click = function () {
			cursorEl.classList.add("press");
			setTimeout(function () { cursorEl.classList.remove("press"); }, 160);
			ripple.classList.remove("go");
			void ripple.offsetWidth;
			ripple.classList.add("go");
		};
		var toastTimer = 0;
		var toast = function (i) {
			toasts.forEach(function (t, k) { t.classList.toggle("show", k === i); });
			clearTimeout(toastTimer);
			toastTimer = setTimeout(function () { toasts.forEach(function (t) { t.classList.remove("show"); }); }, 3200);
		};

		var dl = null; // active download: { title, pct, speed, hist, rate }
		var renderMock = function (title, right, pct, speed) {
			mGame.textContent = title;
			mPct.textContent = right;
			mBar.style.transform = "scaleX(" + (pct / 100) + ")";
			mSpeed.textContent = speed;
			var hist = dl ? dl.hist : [];
			var pts = hist.map(function (v, i) { return (i * (120 / 29)).toFixed(1) + "," + (24 - (v - 20) / 90 * 24).toFixed(1); });
			mLine.setAttribute("points", pts.length > 1 ? pts.join(" ") : "0,24 120,24");
		};
		var idle = function (title, right) { dl = null; mock.classList.remove("is-done"); renderMock(title, right, 0, "idle"); };
		var done = function (title) { mock.classList.add("is-done"); renderMock(title, "100%", 100, "done"); dl = null; };
		var startDl = function (title, rate) { mock.classList.remove("is-done"); dl = { title: title, pct: 0, speed: 60, hist: [], rate: rate }; };

		var steps = [
			function () { scene("install"); cursorTo(58, 52); idle("Genshin Impact", "not installed"); return 900; },
			function () { cursorTo(84, 86); return 1300; },
			function () { click(); startDl("Downloading Genshin Impact", 0.2); return -1; },
			function () { done("Genshin Impact installed"); toast(3); return 1600; },
			function () { scene("update"); cursorTo(66, 56); idle("Punishing: Gray Raven", "update"); return 1000; },
			function () { cursorTo(84, 89); return 1200; },
			function () { click(); startDl("Patching Punishing: Gray Raven", 0.42); toast(0); return -1; },
			function () { done("Up to date, 1.2 GB saved"); return 1500; },
			function () { scene("play"); cursorTo(62, 60); idle("Zenless Zone Zero", "ready"); toast(2); return 1100; },
			function () { cursorTo(84, 89); return 1200; },
			function () { click(); launchText.textContent = "Launching Zenless Zone Zero"; launchEl.classList.add("on"); toast(1); return 2300; },
			function () { launchEl.classList.remove("on"); cursorTo(104, 74); return 900; }
		];
		var stepIdx = 0, wait = 0, lastT = 0, acc = 0;
		var runStep = function () {
			wait = steps[stepIdx]();
			stepIdx = (stepIdx + 1) % steps.length;
		};
		var tickDemo = function (t) {
			var dt = lastT ? Math.min(t - lastT, 100) : 16;
			lastT = t;
			if (dl) {
				acc += dt;
				if (acc >= 120) { // text updates at ~8 fps are plenty
					var s = acc / 1000;
					acc = 0;
					dl.speed = Math.max(24, Math.min(108, dl.speed + (Math.random() - 0.5) * 16));
					dl.hist.push(dl.speed);
					if (dl.hist.length > 30) dl.hist.shift();
					dl.pct = Math.min(100, dl.pct + dl.speed * s * dl.rate);
					renderMock(dl.title, Math.floor(dl.pct) + "%", dl.pct, dl.speed.toFixed(1) + " MB/s");
					if (dl.pct >= 100) runStep();
				}
				return;
			}
			wait -= dt;
			if (wait <= 0) runStep();
		};
		if (reduceMotion) {
			dl = { hist: [50, 58, 61, 70, 66, 72, 80, 76, 74, 82] };
			renderMock("Downloading Genshin Impact", "64%", 64, "74.0 MB/s");
		} else if ("IntersectionObserver" in window) {
			new IntersectionObserver(function (entries) {
				if (entries[0].isIntersecting) { lastT = 0; loop.add(tickDemo); } else { loop.remove(tickDemo); }
			}).observe(hero);
		}
	}

	/* ---- typing terminal for install commands ----
	   Commands type themselves each time their row scrolls into view (and when a
	   tab is switched). Copy buttons always copy the full command from data-copy. */
	var typeTargets = $$(".cmd code[data-type]");
	if (typeTargets.length && !reduceMotion && "IntersectionObserver" in window) {
		var items = [];
		typeTargets.forEach(function (code) {
			var node = code.lastChild;
			if (!node || node.nodeType !== 3) return;
			items.push({ code: code, node: node, full: node.nodeValue, timers: [] });
		});
		var stopTyping = function (it) {
			it.timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
			it.timers = [];
		};
		var typeOne = function (it, delay) {
			stopTyping(it);
			it.node.nodeValue = "";
			it.code.classList.remove("is-typed");
			it.code.classList.add("is-typing");
			it.timers.push(setTimeout(function () {
				var i = 0;
				var step = Math.max(12, Math.min(26, 650 / it.full.length));
				var iv = setInterval(function () {
					i++;
					it.node.nodeValue = it.full.slice(0, i);
					if (i >= it.full.length) {
						clearInterval(iv);
						it.code.classList.remove("is-typing");
						it.code.classList.add("is-typed");
					}
				}, step);
				it.timers.push(iv);
			}, delay));
		};
		var rowsOf = $$(".dl-item").map(function (row) {
			return { row: row, items: items.filter(function (it) { return row.contains(it.code); }), armed: true };
		});
		var typeIO = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				var entry = rowsOf.filter(function (x) { return x.row === e.target; })[0];
				if (!entry) return;
				if (e.isIntersecting && e.intersectionRatio >= 0.25 && entry.armed) {
					entry.armed = false;
					entry.items.forEach(function (it, i) { typeOne(it, 120 + i * 140); });
				} else if (!e.isIntersecting) {
					// left the screen: finish instantly and re-arm for the next visit
					entry.armed = true;
					entry.items.forEach(function (it) { stopTyping(it); it.node.nodeValue = it.full; it.code.classList.remove("is-typing"); });
				}
			});
		}, { threshold: [0, 0.25] });
		rowsOf.forEach(function (x) { typeIO.observe(x.row); });
	}

	/* ---- pointer effects: tilt + spotlight on cards, magnetic buttons ---- */
	if (finePointer && !reduceMotion) {
		var bindTilt = function (el, max) {
			var pending = null;
			var apply = function () {
				if (!pending) return;
				var r = el.getBoundingClientRect();
				var px = (pending.x - r.left) / r.width;
				var py = (pending.y - r.top) / r.height;
				el.style.setProperty("--ry", ((px - 0.5) * max * 2).toFixed(2) + "deg");
				el.style.setProperty("--rx", ((0.5 - py) * max * 2).toFixed(2) + "deg");
				el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
				el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
				pending = null;
			};
			el.addEventListener("pointermove", function (e) {
				if (!pending) requestAnimationFrame(apply);
				pending = { x: e.clientX, y: e.clientY };
				el.classList.add("is-tilting");
			});
			el.addEventListener("pointerleave", function () {
				pending = null;
				el.classList.remove("is-tilting");
				el.style.setProperty("--rx", "0deg");
				el.style.setProperty("--ry", "0deg");
			});
		};
		$$(".feature.tilt").forEach(function (el) { bindTilt(el, 5); });
		gameCards.then(function (cards) { cards.forEach(function (el) { bindTilt(el, 5); }); });
		$$(".shot.tilt").forEach(function (el) { bindTilt(el, 3); });
		var heroShot = $(".hero-shot");
		if (heroShot && window.innerWidth > 920) bindTilt(heroShot, 4);

		$$(".magnetic").forEach(function (btn) {
			btn.addEventListener("pointermove", function (e) {
				var r = btn.getBoundingClientRect();
				var dx = (e.clientX - (r.left + r.width / 2)) / r.width;
				var dy = (e.clientY - (r.top + r.height / 2)) / r.height;
				btn.style.setProperty("--mx-btn", (dx * 10).toFixed(1) + "px");
				btn.style.setProperty("--my-btn", (dy * 8 - 2).toFixed(1) + "px");
			});
			btn.addEventListener("pointerleave", function () {
				btn.style.setProperty("--mx-btn", "0px");
				btn.style.setProperty("--my-btn", "0px");
			});
		});
	}

	/* ---- background: two ribbon "tails" made of strands ----
	   Each tail follows an S-shaped curve across the page. Strands sway on their own,
	   bend away from the pointer, swing with scroll speed, and carry small light
	   packets along their length. */
	var sky = $(".sky");
	if (sky && sky.getContext) {
		var ctx = sky.getContext("2d");
		var dpr = Math.min(window.devicePixelRatio || 1, 2);
		var W = 0, H = 0;
		var STRANDS = coarse ? 9 : 15;
		var POINTS = coarse ? 26 : 38;
		var pointer = { x: -9999, y: -9999 };
		var gust = 0;
		var lastScroll = window.scrollY;
		var tails = [];
		var packets = [];
		var fadeX = null, fadeTop = null;
		var bez = function (p0, p1, p2, p3, u) {
			var v = 1 - u;
			return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
		};
		var bezD = function (p0, p1, p2, p3, u) {
			var v = 1 - u;
			return 3 * v * v * (p1 - p0) + 6 * v * u * (p2 - p1) + 3 * u * u * (p3 - p2);
		};
		var newPacket = function (u) {
			return { tail: Math.random() < 0.5 ? 0 : 1, strand: Math.floor(Math.random() * STRANDS), u: u || 0, v: 0.00005 + Math.random() * 0.00008 };
		};
		var side = 0;
		var layout = function () {
			// The tails live in the empty margins beside the 1180px content column.
			var margin = Math.max(0, (W - 1180) / 2);
			side = Math.max(margin, Math.min(W * 0.07, 90));
			var left = {
				a: [-0.04 * W, -0.12 * H], c1: [side * 1.5, 0.25 * H], c2: [-side * 0.5, 0.62 * H], b: [side * 0.8, 1.12 * H],
				c0: "139, 92, 246", c1c: "217, 70, 239", phase: 0
			};
			var right = {
				a: [W * 1.04, -0.12 * H], c1: [W - side * 1.5, 0.3 * H], c2: [W + side * 0.5, 0.68 * H], b: [W - side * 0.8, 1.12 * H],
				c0: "192, 38, 211", c1c: "34, 211, 238", phase: 2.1
			};
			tails = [left, right];
			tails.forEach(function (tl) {
				tl.base = [];
				for (var j = 0; j < POINTS; j++) {
					var u = j / (POINTS - 1);
					var x = bez(tl.a[0], tl.c1[0], tl.c2[0], tl.b[0], u);
					var y = bez(tl.a[1], tl.c1[1], tl.c2[1], tl.b[1], u);
					var dx = bezD(tl.a[0], tl.c1[0], tl.c2[0], tl.b[0], u);
					var dy = bezD(tl.a[1], tl.c1[1], tl.c2[1], tl.b[1], u);
					var len = Math.sqrt(dx * dx + dy * dy) || 1;
					tl.base.push({ x: x, y: y, nx: -dy / len, ny: dx / len, u: u });
				}
				tl.off = [];
				tl.pts = [];
				for (var s = 0; s < STRANDS; s++) {
					tl.off.push(new Float32Array(POINTS));
					tl.pts.push(new Float32Array(POINTS * 2));
				}
				tl.grad = ctx.createLinearGradient(tl.a[0], tl.a[1], tl.b[0], tl.b[1]);
				tl.grad.addColorStop(0, "rgba(" + tl.c0 + ", 0)");
				tl.grad.addColorStop(0.2, "rgba(" + tl.c0 + ", .42)");
				tl.grad.addColorStop(0.65, "rgba(" + tl.c1c + ", .32)");
				tl.grad.addColorStop(1, "rgba(" + tl.c1c + ", 0)");
				tl.glow = ctx.createLinearGradient(tl.a[0], tl.a[1], tl.b[0], tl.b[1]);
				tl.glow.addColorStop(0, "rgba(" + tl.c0 + ", 0)");
				tl.glow.addColorStop(0.3, "rgba(" + tl.c0 + ", .04)");
				tl.glow.addColorStop(0.7, "rgba(" + tl.c1c + ", .035)");
				tl.glow.addColorStop(1, "rgba(" + tl.c1c + ", 0)");
			});
			// Fade masks: strands mostly disappear over the content column and under the header.
			var l0 = Math.max(0, margin - 40) / W;
			var l1 = Math.min(0.48, (margin + 140) / W);
			fadeX = ctx.createLinearGradient(0, 0, W, 0);
			fadeX.addColorStop(0, "rgba(0, 0, 0, 0)");
			fadeX.addColorStop(l0, "rgba(0, 0, 0, 0)");
			fadeX.addColorStop(l1, "rgba(0, 0, 0, .85)");
			fadeX.addColorStop(1 - l1, "rgba(0, 0, 0, .85)");
			fadeX.addColorStop(1 - l0, "rgba(0, 0, 0, 0)");
			fadeX.addColorStop(1, "rgba(0, 0, 0, 0)");
			fadeTop = ctx.createLinearGradient(0, 0, 0, 200);
			fadeTop.addColorStop(0, "rgba(0, 0, 0, .9)");
			fadeTop.addColorStop(0.4, "rgba(0, 0, 0, .7)");
			fadeTop.addColorStop(1, "rgba(0, 0, 0, 0)");
			packets = [];
			for (var k = 0; k < (coarse ? 3 : 6); k++) packets.push(newPacket(Math.random()));
		};
		var resize = function () {
			W = window.innerWidth;
			H = window.innerHeight;
			sky.width = Math.round(W * dpr);
			sky.height = Math.round(H * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			layout();
		};
		var spread = function (u) { return side * 0.6 * (0.35 + Math.sin(Math.PI * Math.min(1, u * 1.15))); };
		var computeTail = function (tl, t) {
			var R = 170;
			for (var s = 0; s < STRANDS; s++) {
				var o = STRANDS === 1 ? 0 : s / (STRANDS - 1) - 0.5;
				var off = tl.off[s];
				var pts = tl.pts[s];
				for (var j = 0; j < POINTS; j++) {
					var b = tl.base[j];
					var u = b.u;
					var sway = Math.sin(u * 4.2 - t * 0.0006 + s * 0.42 + tl.phase) * (6 + 26 * u)
						+ Math.sin(u * 9 + t * 0.0004 + s) * 4 * u
						+ gust * u * (0.5 + o) * 0.6;
					var px = b.x + b.nx * (o * spread(u) + sway);
					var py = b.y + b.ny * (o * spread(u) + sway);
					// bend away from the pointer, eased so strands drift back
					var dx = px - pointer.x, dy = py - pointer.y;
					var d2 = dx * dx + dy * dy;
					var target = 0;
					if (d2 < R * R) {
						var d = Math.sqrt(d2);
						target = (dx * b.nx + dy * b.ny >= 0 ? 1 : -1) * (1 - d / R) * (1 - d / R) * 60;
					}
					off[j] += (target - off[j]) * 0.08;
					pts[j * 2] = px + b.nx * off[j];
					pts[j * 2 + 1] = py + b.ny * off[j];
				}
			}
		};
		var strokeStrand = function (pts) {
			ctx.beginPath();
			ctx.moveTo(pts[0], pts[1]);
			for (var j = 1; j < POINTS - 1; j++) {
				var mx = (pts[j * 2] + pts[j * 2 + 2]) / 2;
				var my = (pts[j * 2 + 1] + pts[j * 2 + 3]) / 2;
				ctx.quadraticCurveTo(pts[j * 2], pts[j * 2 + 1], mx, my);
			}
			ctx.lineTo(pts[(POINTS - 1) * 2], pts[(POINTS - 1) * 2 + 1]);
			ctx.stroke();
		};
		var pointAt = function (pts, u) {
			var f = Math.max(0, Math.min(0.9999, u)) * (POINTS - 1);
			var j = Math.floor(f), r = f - j;
			return [pts[j * 2] + (pts[j * 2 + 2] - pts[j * 2]) * r, pts[j * 2 + 1] + (pts[j * 2 + 3] - pts[j * 2 + 1]) * r];
		};
		var lastFrame = 0;
		var draw = function (t) {
			var dt = lastFrame ? Math.min(t - lastFrame, 50) : 16;
			lastFrame = t;
			var sy = window.scrollY;
			gust += (sy - lastScroll) * 0.35;
			lastScroll = sy;
			gust = Math.max(-140, Math.min(140, gust * 0.94));
			ctx.clearRect(0, 0, W, H);
			ctx.globalCompositeOperation = "lighter";
			ctx.lineCap = "round";
			tails.forEach(function (tl) {
				computeTail(tl, t);
				// soft volume behind the strands
				ctx.strokeStyle = tl.glow;
				ctx.lineWidth = side * 0.9;
				strokeStrand(tl.pts[Math.floor(STRANDS / 2)]);
				ctx.strokeStyle = tl.grad;
				for (var s = 0; s < STRANDS; s++) {
					var edge = Math.abs(s / (STRANDS - 1) - 0.5) * 2;
					ctx.lineWidth = 1.4 - edge * 0.9;
					strokeStrand(tl.pts[s]);
				}
			});
			// light packets travelling down the strands
			for (var k = 0; k < packets.length; k++) {
				var p = packets[k];
				p.u += p.v * dt;
				if (p.u > 1) { packets[k] = newPacket(0); continue; }
				var pts = tails[p.tail].pts[p.strand];
				for (var trail = 0; trail < 7; trail++) {
					var q = pointAt(pts, p.u - trail * 0.007);
					ctx.beginPath();
					ctx.fillStyle = "rgba(240, 225, 255, " + (0.75 - trail * 0.1).toFixed(2) + ")";
					ctx.arc(q[0], q[1], Math.max(0.4, 1.8 - trail * 0.22), 0, Math.PI * 2);
					ctx.fill();
				}
			}
			ctx.globalCompositeOperation = "destination-out";
			ctx.fillStyle = fadeX;
			ctx.fillRect(0, 0, W, H);
			ctx.fillStyle = fadeTop;
			ctx.fillRect(0, 0, W, 200);
			ctx.globalCompositeOperation = "source-over";
		};
		var resizeTimer = 0;
		resize();
		window.addEventListener("resize", function () {
			clearTimeout(resizeTimer);
			resizeTimer = setTimeout(function () { resize(); if (reduceMotion) draw(4000); }, 150);
		});
		if (reduceMotion) {
			draw(4000);
		} else {
			if (finePointer) {
				window.addEventListener("pointermove", function (e) { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
				document.addEventListener("pointerleave", function () { pointer.x = -9999; pointer.y = -9999; });
			}
			loop.add(draw);
		}
	}

	/* ---- soft light that follows the pointer ---- */
	if (finePointer && !reduceMotion) {
		var glow = document.createElement("div");
		glow.className = "cursor-glow";
		glow.setAttribute("aria-hidden", "true");
		document.body.appendChild(glow);
		var gx = 0, gy = 0, tx = 0, ty = 0, glowOn = false;
		window.addEventListener("pointermove", function (e) {
			tx = e.clientX; ty = e.clientY;
			if (!glowOn) { glowOn = true; gx = tx; gy = ty; glow.classList.add("on"); }
		}, { passive: true });
		loop.add(function () {
			if (!glowOn) return;
			gx += (tx - gx) * 0.12;
			gy += (ty - gy) * 0.12;
			glow.style.transform = "translate3d(" + gx.toFixed(1) + "px, " + gy.toFixed(1) + "px, 0)";
		});
	}

	/* ---- word band: two crossing rows, speed follows scrolling ----
	   Same idea as the ticker: two identical groups, each wider than the row,
	   and the position wraps by exactly one group width. */
	var band = $(".band[data-words]");
	if (band) {
		var words = band.dataset.words.split("|");
		var rows = $$(".band-row", band).map(function (row, r) {
			var track = document.createElement("div");
			track.className = "band-track";
			var list = r ? words.slice().reverse() : words;
			var groups = [];
			for (var g = 0; g < 2; g++) {
				var group = document.createElement("div");
				group.className = "band-group";
				for (var rep = 0; rep < 3; rep++) {
					list.forEach(function (w) {
						var span = document.createElement("span");
						span.className = "band-word";
						span.appendChild(document.createTextNode(w));
						var star = document.createElement("i");
						star.textContent = String.fromCharCode(10022);
						span.appendChild(star);
						group.appendChild(span);
					});
				}
				track.appendChild(group);
				groups.push(group);
			}
			row.appendChild(track);
			return { track: track, group: groups[0], x: 0, dir: r ? 1 : -1, gw: 0 };
		});
		var measureBand = function () { rows.forEach(function (row) { row.gw = row.group.offsetWidth; }); };
		measureBand();
		if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureBand);
		window.addEventListener("resize", measureBand);
		if (!reduceMotion && "IntersectionObserver" in window) {
			var bandLast = window.scrollY, boost = 0, bandT = 0;
			var tickBand = function (t) {
				var dt = bandT ? Math.min(t - bandT, 50) : 16;
				bandT = t;
				var sy = window.scrollY;
				boost = boost * 0.92 + Math.abs(sy - bandLast) * 0.2;
				bandLast = sy;
				rows.forEach(function (row) {
					if (!row.gw) return;
					row.x += row.dir * (0.04 + boost * 0.015) * dt;
					row.x = ((row.x % row.gw) + row.gw) % row.gw; // always within one group
					row.track.style.transform = "translate3d(" + (-row.x).toFixed(1) + "px, 0, 0)";
				});
			};
			new IntersectionObserver(function (entries) {
				if (entries[0].isIntersecting) { bandT = 0; loop.add(tickBand); } else { loop.remove(tickBand); }
			}).observe(band);
		}
	}

	/* ---- section headings: letters wave in the first time they are seen ---- */
	var heads = $$(".section-head h2");
	if (heads.length && !reduceMotion && "IntersectionObserver" in window) {
		heads.forEach(function (h2) {
			var text = h2.textContent;
			h2.setAttribute("aria-label", text);
			h2.textContent = "";
			var n = 0;
			text.split(" ").forEach(function (word, wi) {
				if (wi) h2.appendChild(document.createTextNode(" "));
				var w = document.createElement("span");
				w.className = "split-word";
				w.setAttribute("aria-hidden", "true");
				word.split("").forEach(function (ch) {
					var c = document.createElement("span");
					c.className = "split-ch";
					c.textContent = ch;
					c.style.animationDelay = (n++ * 28) + "ms";
					w.appendChild(c);
				});
				h2.appendChild(w);
			});
			h2.classList.add("is-split");
		});
		var headIO = new IntersectionObserver(function (entries) {
			entries.forEach(function (e) {
				if (e.isIntersecting) { e.target.classList.add("in-view"); headIO.unobserve(e.target); }
			});
		}, { threshold: 0.6 });
		heads.forEach(function (h2) { headIO.observe(h2); });
	}

	/* ---- games: a highlight wave runs across the grid while it is on screen ---- */
	if (gamesGrid && !reduceMotion && "IntersectionObserver" in window) gameCards.then(function (cards) {
		if (!cards.length) return;
		var waveTimer = 0;
		var wave = function () {
			cards.forEach(function (card, i) {
				setTimeout(function () {
					card.classList.remove("ping");
					void card.offsetWidth;
					card.classList.add("ping");
				}, i * 90);
			});
		};
		new IntersectionObserver(function (entries) {
			clearInterval(waveTimer);
			if (entries[0].isIntersecting) { wave(); waveTimer = setInterval(wave, 5200); }
		}, { threshold: 0.3 }).observe(gamesGrid);
	});

	/* ---- sparks on primary clicks ---- */
	if (!reduceMotion && Element.prototype.animate) {
		var sparkLayer = document.createElement("div");
		sparkLayer.className = "spark-layer";
		sparkLayer.setAttribute("aria-hidden", "true");
		document.body.appendChild(sparkLayer);
		document.addEventListener("pointerdown", function (e) {
			if (!e.target.closest || !e.target.closest(".btn-primary, .copy-btn, .tab")) return;
			for (var i = 0; i < 12; i++) {
				var sp = document.createElement("span");
				sp.className = "spark";
				sp.style.left = e.clientX + "px";
				sp.style.top = e.clientY + "px";
				sparkLayer.appendChild(sp);
				var ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.4;
				var dist = 30 + Math.random() * 40;
				var anim = sp.animate([
					{ transform: "translate(0, 0) scale(1)", opacity: 1 },
					{ transform: "translate(" + (Math.cos(ang) * dist).toFixed(1) + "px, " + (Math.sin(ang) * dist).toFixed(1) + "px) scale(0)", opacity: 0 }
				], { duration: 520 + Math.random() * 200, easing: "cubic-bezier(.16, 1, .3, 1)" });
				anim.onfinish = (function (el) { return function () { el.remove(); }; })(sp);
			}
		});
	}

	/* ---- console: Ctrl + backtick, or the button in the footer ---- */
	var con = $("#console");
	if (con && typeof con.showModal === "function") {
		var out = $(".console-out", con);
		var input = $("#console-input", con);
		var history = [];
		var hIdx = 0;
		var stat = function (name) {
			var el = $('[data-stat="' + name + '"]');
			return el ? (el.getAttribute("aria-label") || el.textContent).trim() : "see the homepage";
		};
		var installs = {
			windows: "winget install TwintailLauncher",
			flatpak: "flatpak install flathub app.twintaillauncher.ttl",
			aur: "yay -S twintaillauncher-bin",
			copr: "sudo dnf copr enable tukandev/TwintailLauncher && sudo dnf install twintaillauncher",
			terra: "sudo dnf install terra-release && sudo dnf install twintaillauncher",
			nix: "see https://twintaillauncher.app/#download for the flake snippets"
		};
		var print = function (text, cls) {
			var line = document.createElement("div");
			if (cls) line.className = cls;
			line.textContent = text;
			out.appendChild(line);
			out.scrollTop = out.scrollHeight;
		};
		var go = function (url) { print("opening " + url, "c-ok"); window.open(url, "_blank", "noopener"); };
		var commands = {
			help: function () {
				print("help                 this list\n" +
					"games                supported games\n" +
					"stats                live project numbers\n" +
					"install <platform>   windows | flatpak | aur | copr | terra | nix\n" +
					"github | discord     open the project pages\n" +
					"donate               ways to support TTL\n" +
					"clear                clear the screen\n" +
					"exit                 close the console");
			},
			games: function () {
				var list = $$(".game-card").map(function (c) { return "  - " + c.dataset.game; });
				print(list.length ? list.join("\n") : "Open the homepage for the full list.");
			},
			stats: function () {
				print("supported games   " + stat("supported-games") + "\n" +
					"github stars      " + stat("github-stars") + "\n" +
					"flathub / month   " + stat("flathub-monthly") + "\n" +
					"flathub total     " + stat("flathub-total"));
			},
			install: function (arg) {
				var key = (arg || "").toLowerCase();
				if (!installs[key]) { print("usage: install windows | flatpak | aur | copr | terra | nix", "c-err"); return; }
				print(installs[key], "c-ok");
				if (key !== "nix") {
					var note = document.createElement("div");
					out.appendChild(note);
					copyText(installs[key]).then(function () { note.textContent = "(copied to clipboard)"; }, function () {});
				}
			},
			github: function () { go("https://github.com/TwintailTeam/TwintailLauncher"); },
			discord: function () { go("https://discord.gg/nDMJDwuj7s"); },
			donate: function () {
				print("Open Collective  https://opencollective.com/twintaillauncher\n" +
					"Ko-fi            https://ko-fi.com/twintailteam\n" +
					"Liberapay        https://liberapay.com/TwintailTeam");
			},
			clear: function () { out.textContent = ""; },
			exit: function () { con.close(); }
		};
		var run = function (line) {
			var parts = line.trim().split(/\s+/);
			var name = (parts[0] || "").toLowerCase();
			if (!name) return;
			print("$ " + line, "c-cmd");
			if (commands[name]) commands[name](parts[1]);
			else if (name === "sudo") print("nice try. TTL never needs root to launch a game.", "c-err");
			else print("command not found: " + name + " (try help)", "c-err");
		};
		var openConsole = function () {
			if (con.open) return;
			if (!out.childNodes.length) print("Twintail Launcher console. Type help to see what it can do.", "c-ok");
			con.showModal();
			input.focus();
		};
		$(".console-in", con).addEventListener("submit", function (e) {
			e.preventDefault();
			var v = input.value;
			if (v.trim()) { history.push(v); hIdx = history.length; }
			input.value = "";
			run(v);
		});
		input.addEventListener("keydown", function (e) {
			if (e.key === "ArrowUp" && hIdx > 0) { e.preventDefault(); input.value = history[--hIdx]; }
			if (e.key === "ArrowDown") { e.preventDefault(); hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] || ""; }
		});
		$(".console-close", con).addEventListener("click", function () { con.close(); });
		con.addEventListener("click", function (e) { if (e.target === con) con.close(); });
		$$(".console-open").forEach(function (b) { b.addEventListener("click", openConsole); });
		document.addEventListener("keydown", function (e) {
			if ((e.ctrlKey || e.metaKey) && (e.key === BACKTICK || e.code === "Backquote")) {
				e.preventDefault();
				if (con.open) con.close(); else openConsole();
			}
		});
	}
})();
