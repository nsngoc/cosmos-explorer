let steps = [];
let chapters = [];

async function loadHero() {
    const hero = document.getElementById('hero');
    const question = document.getElementById('hero-question');
    const credit = document.getElementById('hero-credit');

    try {
        const res = await fetch('/api/hero');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();

        question.textContent = data.question;

        hero.style.backgroundImage =
            'linear-gradient(180deg, rgba(13, 5, 36, 0.92) 0%, ' +
            'rgba(43, 22, 112, 0.72) 55%, rgba(169, 164, 196, 0.85) 100%), ' +
            'url("' + data.image.url + '")';

        credit.textContent = data.image.title + ' · ' + data.image.credit;

        steps = data.steps;
        chapters = data.chapters;
    } catch (err) {
        console.warn('Không tải được hero:', err);

    }
}

let index = -1;

function showSources(sources) {
    const box = document.getElementById('step-sources');
    box.replaceChildren();
    if (!sources || sources.length === 0) {
        box.hidden = true;
        return;
    }

    box.append('Sources: ');
    sources.forEach((src, i) => {
        if (i > 0) box.append(' · ');
        if (/^https?:\/\//.test(src.url)) {
            const a = document.createElement('a');
            a.href = src.url;
            a.textContent = src.name;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            box.append(a);
        } else {
            box.append(src.name);
        }
    });
    box.hidden = false;
}

function render(dir) {
    const intro = document.getElementById('hero-intro');
    const card = document.getElementById('step-card');
    const prev = document.getElementById('hero-prev');

    const inIntro = index === -1;
    intro.hidden = !inIntro;
    card.hidden = inIntro;
    prev.hidden = inIntro;

    if (!inIntro) {
        const s = steps[index];
        document.getElementById('step-when').textContent = s.when;
        document.getElementById('step-title').textContent = s.title;
        document.getElementById('step-desc').textContent = s.description;
        document.getElementById('step-idea').textContent = s.idea;
        document.getElementById('step-fact').textContent = s.fact;

        const chapter = chapters.find(c => c.number === s.chapter);
        document.getElementById('step-chapter').textContent =
            chapter ? 'Chapter ' + chapter.number + ' · ' + chapter.title : '';

        document.getElementById('step-count').textContent =
            (index + 1) + ' / ' + steps.length;
        document.getElementById('step-bar').style.width =
            ((index + 1) / steps.length * 100) + '%';

        showSources(s.sources);
    }

    const shown = inIntro ? intro : card;
    shown.classList.remove('from-right', 'from-left');
    void shown.offsetWidth;
    shown.classList.add(dir > 0 ? 'from-right' : 'from-left');
}

const LEAVE_MS = 300;
let busy = false;

function go(newIndex, dir) {
    if (busy) return;
    busy = true;

    const old = index === -1
        ? document.getElementById('hero-intro')
        : document.getElementById('step-card');

    old.classList.remove('from-right', 'from-left');
    old.classList.add(dir > 0 ? 'leave-left' : 'leave-right');

    setTimeout(() => {
        old.classList.remove('leave-left', 'leave-right');
        index = newIndex;
        render(dir);
        busy = false;
    }, LEAVE_MS);
}

document.getElementById('hero-next').addEventListener('click', () => {
    if (steps.length === 0) return;
    const next = index + 1;
    go(next >= steps.length ? -1 : next, 1);
});

document.getElementById('hero-prev').addEventListener('click', () => {
    if (index > -1) go(index - 1, -1);
});

const audio = new Audio();
audio.loop = true;
audio.volume = 0.5;

async function loadMusic() {
    try {
        const res = await fetch('/api/music?limit=1');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const body = await res.json();
        const track = body.data[0];
        if (!track || !track.audio_url) return;

        audio.src = track.audio_url;
        document.getElementById('music-label').textContent =
            '♪ ' + track.title + (track.artist ? ' · ' + track.artist : '');
        document.getElementById('music').hidden = false;
    } catch (err) {
        console.warn('Không tải được nhạc:', err);
    }
}

const musicBtn = document.getElementById('music-btn');

document.getElementById('music-volume').addEventListener('input', (e) => {
    audio.volume = Number(e.target.value) / 100;
});

musicBtn.addEventListener('click', () => {
    if (audio.paused) {
        audio.play().catch(err => console.warn('Không phát được nhạc:', err));
    } else {
        audio.pause();
    }
});

audio.addEventListener('play', () => {
    musicBtn.classList.add('playing');
    musicBtn.setAttribute('aria-label', 'Pause music');
});
audio.addEventListener('pause', () => {
    musicBtn.classList.remove('playing');
    musicBtn.setAttribute('aria-label', 'Play music');
});

loadHero();
loadMusic();