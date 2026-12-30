// DOM references
const movieSearch = document.getElementById('movieSearch');
const movieDropdown = document.getElementById('movieDropdown');
const titleBackdrop = document.getElementById('titleBackdrop');
const titleType = document.getElementById('titleType');
const titleName = document.getElementById('titleName');
const titleOverview = document.getElementById('titleOverview');
const titleYear = document.getElementById('titleYear');
const recentReleaseWarning = document.getElementById('recentReleaseWarning');
const seasonPanel = document.getElementById('seasonPanel');
const seasonList = document.getElementById('seasonList');
const streamsPanel = document.getElementById('streamsPanel');
const streamsKicker = document.getElementById('streamsKicker');
const streamsHeading = document.getElementById('streamsHeading');
const streamSearch = document.getElementById('streamSearch');
const streamList = document.getElementById('streamList');
const selectionBar = document.getElementById('selectionBar');
const selectionName = document.getElementById('selectionName');

// Application state
const imdbIdFromUrl = new URLSearchParams(window.location.search).get('id');
let allStreams = [];
let activeHash = null;
let activeStream = null;
let searchTimeout;
let searchRequestId = 0;
let mediaSelectionId = 0;
let selectedMediaType = null;
let selectedTmdbId = null;
let selectedImdbId = null;
let selectedTitle = null;
let selectedSeason = null;
let seasons = [];

// Selection and stream actions
function updateSelectionBar(stream) {
    activeStream = stream;
    activeHash = stream.infoHash;
    selectionName.textContent = stream.name || stream.title || stream.infoHash;
    selectionBar.classList.add('visible');
    document.body.classList.add('has-selection');
}

function clearSelection() {
    activeHash = null;
    activeStream = null;
    selectionBar.classList.remove('visible');
    document.body.classList.remove('has-selection');
    document.querySelectorAll('.stream-option.active').forEach(element => element.classList.remove('active'));
}

function selectStream(stream, element) {
    updateSelectionBar(stream);
    document.querySelectorAll('.stream-option.active').forEach(active => active.classList.remove('active'));
    element.classList.add('active');
}

function openWebtor() {
    const infoHash = String(activeHash || '').trim();
    if (!/^[a-f0-9]{40}$/i.test(infoHash)) {
        alert('This stream does not contain a valid torrent info hash.');
        return;
    }
    window.location.assign(`https://webtor.io/${infoHash}`);
}

function openMagnet() {
    if (!/^[a-f0-9]{40}$/i.test(activeHash || '')) {
        alert('This stream does not contain a valid torrent info hash.');
        return;
    }
    window.location.href = `magnet:?xt=urn:btih:${activeHash}`;
}

document.getElementById('downloadBtn').addEventListener('click', openWebtor);
document.getElementById('streamBtn').addEventListener('click', openWebtor);
document.getElementById('magnetBtn').addEventListener('click', openMagnet);

// Search movies and series
movieSearch.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    const query = movieSearch.value.trim();
    const requestId = ++searchRequestId;

    if (query.length < 2) {
        movieDropdown.innerHTML = '';
        movieDropdown.style.display = 'none';
        return;
    }

    movieDropdown.innerHTML = '<div class="movie-empty">Searching...</div>';
    movieDropdown.style.display = 'block';
    searchTimeout = setTimeout(() => searchTitles(query, requestId), 300);
});

async function searchTitles(query, requestId) {
    try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) throw new Error(`Search failed: HTTP ${response.status}`);
        const data = await response.json();
        if (requestId !== searchRequestId) return;
        renderSearchResults(data.results || []);
    } catch (error) {
        if (requestId !== searchRequestId) return;
        console.error('Movie and series search failed:', error);
        movieDropdown.innerHTML = '<div class="movie-empty">Search failed. Try again.</div>';
        movieDropdown.style.display = 'block';
    }
}

function renderSearchResults(results) {
    movieDropdown.innerHTML = '';
    if (!results.length) {
        movieDropdown.innerHTML = '<div class="movie-empty">No movies or series found.</div>';
        movieDropdown.style.display = 'block';
        return;
    }

    for (const item of results) {
        const isMovie = item.media_type === 'movie';
        const title = isMovie ? item.title : item.name;
        const releaseDate = isMovie ? item.release_date : item.first_air_date;
        const year = releaseDate ? releaseDate.slice(0, 4) : 'Year unknown';
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'movie-option';

        if (item.poster_path) {
            const poster = document.createElement('img');
            poster.className = 'movie-poster';
            poster.alt = '';
            poster.loading = 'lazy';
            poster.src = `https://image.tmdb.org/t/p/w92${item.poster_path}`;
            poster.onerror = () => {
                const fallback = document.createElement('span');
                fallback.className = 'movie-poster-placeholder';
                fallback.textContent = '▧';
                poster.replaceWith(fallback);
            };
            option.appendChild(poster);
        } else {
            const fallback = document.createElement('span');
            fallback.className = 'movie-poster-placeholder';
            fallback.textContent = '▧';
            option.appendChild(fallback);
        }

        const copy = document.createElement('span');
        copy.className = 'movie-result-copy';
        const titleElement = document.createElement('span');
        titleElement.className = 'movie-title';
        titleElement.textContent = title || 'Untitled';
        const metaElement = document.createElement('span');
        metaElement.className = 'movie-meta';
        metaElement.textContent = `${isMovie ? 'Movie' : 'TV Series'} · ${year}`;
        copy.append(titleElement, metaElement);
        option.appendChild(copy);
        option.addEventListener('click', () => selectTitle(item));
        movieDropdown.appendChild(option);
    }
    movieDropdown.style.display = 'block';
}

// Select a title and automatically prepare its available content.
async function selectTitle(item) {
    const selectionId = ++mediaSelectionId;
    searchRequestId++;
    clearSelection();
    resetBrowseState();

    selectedMediaType = item.media_type;
    selectedTmdbId = String(item.id);
    selectedTitle = item.media_type === 'movie' ? item.title : item.name;
    selectedSeason = null;
    selectedImdbId = null;

    const isMovie = selectedMediaType === 'movie';
    const releaseDate = isMovie ? item.release_date : item.first_air_date;
    titleType.textContent = isMovie ? 'MOVIE' : 'TV SERIES';
    titleName.textContent = selectedTitle || 'Untitled';
    titleOverview.textContent = item.overview || 'No description is available for this title.';
    titleYear.textContent = releaseDate ? releaseDate.slice(0, 4) : '';
    const releaseTimestamp = releaseDate ? Date.parse(`${releaseDate}T00:00:00Z`) : NaN;
    const ageInDays = Math.floor((Date.now() - releaseTimestamp) / 86400000);
    recentReleaseWarning.hidden = !isMovie || !Number.isFinite(releaseTimestamp) || ageInDays < 0 || ageInDays > 30;
    detailPage.classList.add('has-title');
    setBackdrop(item.backdrop_path || item.poster_path);
    movieSearch.value = selectedTitle || '';
    movieDropdown.innerHTML = '';
    movieDropdown.style.display = 'none';

    try {
        const params = new URLSearchParams({ id: selectedTmdbId, type: selectedMediaType });
        const response = await fetch(`/api/imdb?${params}`);
        if (!response.ok) throw new Error(`IMDb lookup failed: HTTP ${response.status}`);
        const data = await response.json();
        if (selectionId !== mediaSelectionId) return;
        if (!data.imdb_id) {
            showMessage(isMovie ? 'No IMDb ID is available for this movie.' : 'No IMDb ID is available for this series.');
            return;
        }

        selectedImdbId = data.imdb_id;
        if (isMovie) {
            streamsPanel.hidden = false;
            streamsKicker.textContent = 'AVAILABLE SOURCES';
            streamsHeading.textContent = 'Streams';
            streamList.innerHTML = '<div class="panel-message">Finding available streams...</div>';
            await loadMovieStreams(selectionId);
        } else {
            seasonPanel.hidden = false;
            streamsPanel.hidden = true;
            seasonList.innerHTML = '<div class="panel-message">Loading seasons...</div>';
            await loadSeasons(selectionId);
        }
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Could not prepare selected title:', error);
        showMessage('Could not load title information. Please try again.');
    }
}

function setBackdrop(path) {
    if (!path) {
        titleBackdrop.style.backgroundImage = '';
        titleBackdrop.classList.remove('visible');
        return;
    }
    titleBackdrop.style.backgroundImage = `url("https://image.tmdb.org/t/p/w1280${path}")`;
    titleBackdrop.classList.add('visible');
}

function resetBrowseState() {
    allStreams = [];
    selectedSeason = null;
    seasons = [];
    seasonPanel.hidden = true;
    streamsPanel.hidden = true;
    seasonList.innerHTML = '';
    streamList.innerHTML = '';
    streamSearch.value = '';
    streamSearch.disabled = true;
    streamsHeading.textContent = 'Streams';
    streamsKicker.textContent = 'AVAILABLE SOURCES';
}

function showMessage(message) {
    seasonPanel.hidden = false;
    seasonList.innerHTML = '';
    const note = document.createElement('div');
    note.className = 'panel-message';
    note.textContent = message;
    seasonList.appendChild(note);
}

async function loadSeasons(selectionId) {
    const response = await fetch(`/api/episodes?id=${encodeURIComponent(selectedTmdbId)}`);
    if (!response.ok) throw new Error(`Season lookup failed: HTTP ${response.status}`);
    const data = await response.json();
    if (selectionId !== mediaSelectionId) return;

    seasons = data.seasons || [];
    seasonList.innerHTML = '';
    if (!seasons.length) {
        seasonList.innerHTML = '<div class="panel-message">No seasons are available for this series.</div>';
        return;
    }

    for (const season of seasons) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'season-option';
        button.dataset.season = season.season_number;
        const name = document.createElement('span');
        name.className = 'season-name';
        name.textContent = season.name || `Season ${season.season_number}`;
        const meta = document.createElement('span');
        meta.className = 'season-meta';
        meta.textContent = `${season.episode_count} ${season.episode_count === 1 ? 'episode' : 'episodes'}`;
        button.append(name, meta);
        button.addEventListener('click', () => selectSeason(season, button));
        seasonList.appendChild(button);
    }
}

async function selectSeason(season, button) {
    const selectionId = ++mediaSelectionId;
    selectedSeason = season.season_number;
    clearSelection();
    document.querySelectorAll('.season-option.active').forEach(element => element.classList.remove('active'));
    button.classList.add('active');

    streamsPanel.hidden = false;
    streamsKicker.textContent = 'SEASON SOURCES';
    streamsHeading.textContent = season.name || `Season ${season.season_number}`;
    streamSearch.value = '';
    streamSearch.disabled = true;
    allStreams = [];
    streamList.innerHTML = '<div class="panel-message">Loading streams for this season...</div>';

    try {
        const streams = await fetchSeasonStreams(selectedImdbId, selectedTmdbId, season.season_number, selectionId);
        if (selectionId !== mediaSelectionId) return;
        allStreams = streams;
        streamSearch.disabled = !streams.length;
        if (!streams.length) {
            streamList.innerHTML = '<div class="panel-message">No streams found for this season.</div>';
            return;
        }
        renderStreams(allStreams);
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Failed to load season streams:', error);
        streamList.innerHTML = '<div class="panel-message">Could not load this season. Please try again.</div>';
    }
}

async function loadMovieStreams(selectionId) {
    const url = `https://torrentio.strem.fun/stream/movie/${encodeURIComponent(selectedImdbId)}.json`;
    const streams = await fetchStreams(url);
    if (selectionId !== mediaSelectionId) return;
    allStreams = streams;
    streamSearch.disabled = !streams.length;
    if (!streams.length) {
        streamList.innerHTML = '<div class="panel-message">No streams found for this movie.</div>';
        return;
    }
    renderStreams(allStreams);
}

// Retrieve every episode's streams for a selected season.
async function fetchSeasonStreams(imdb, tmdbId, seasonNumber, selectionId) {
    const params = new URLSearchParams({ id: String(tmdbId), season: String(seasonNumber) });
    const response = await fetch(`/api/episodes?${params}`);
    if (!response.ok) throw new Error(`Season episode lookup failed: HTTP ${response.status}`);

    const data = await response.json();
    const episodes = data.episodes || [];
    if (!episodes.length) return [];

    const collected = [];
    const seen = new Set();
    const batchSize = 4;

    for (let start = 0; start < episodes.length; start += batchSize) {
        const batch = episodes.slice(start, start + batchSize);
        const results = await Promise.all(batch.map(async episode => {
            const url = `https://torrentio.strem.fun/stream/series/${encodeURIComponent(imdb)}:${encodeURIComponent(seasonNumber)}:${encodeURIComponent(episode.episode_number)}.json`;
            return { episode, streams: await fetchStreams(url) };
        }));

        if (selectionId !== mediaSelectionId) return [];
        for (const result of results) {
            const episodeLabel = `S${seasonNumber}E${String(result.episode.episode_number).padStart(2, '0')}`;
            for (const stream of result.streams) {
                const key = `${String(stream.infoHash || '').toLowerCase()}:${stream.fileIdx ?? ''}`;
                if (seen.has(key)) continue;
                seen.add(key);
                collected.push({ ...stream, episodeLabel });
            }
        }
    }
    return collected;
}

async function fetchStreams(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Stream provider returned HTTP ${response.status}`);
        const data = await response.json();
        return data.streams || [];
    } catch (error) {
        console.error('Failed to fetch streams:', error);
        return [];
    }
}

function renderStreams(streams) {
    streamList.innerHTML = '';
    if (!streams.length) {
        streamList.innerHTML = '<div class="panel-message">No matching streams.</div>';
        return;
    }

    for (const stream of streams) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'stream-option';
        if (stream.infoHash === activeHash) button.classList.add('active');

        const name = document.createElement('span');
        name.className = 'stream-name';
        name.textContent = stream.name || 'Unnamed source';
        const title = document.createElement('span');
        title.className = 'stream-title';
        title.textContent = stream.title || '';
        button.append(name, title);

        if (stream.episodeLabel) {
            const episode = document.createElement('span');
            episode.className = 'stream-episode';
            episode.textContent = stream.episodeLabel;
            button.appendChild(episode);
        }

        button.addEventListener('click', () => selectStream(stream, button));
        streamList.appendChild(button);
    }
}

function filterStreams() {
    const terms = streamSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = allStreams.filter(stream => {
        const text = `${stream.name || ''} ${stream.title || ''} ${stream.episodeLabel || ''}`.toLowerCase();
        return terms.every(term => text.includes(term));
    });
    renderStreams(filtered);
}

streamSearch.addEventListener('input', filterStreams);

document.addEventListener('click', event => {
    if (!event.target.closest('.movie-search')) movieDropdown.style.display = 'none';
});

// Support direct movie links such as ?id=tt1234567.
async function loadMovieFromImdb(imdb) {
    const selectionId = ++mediaSelectionId;
    resetBrowseState();
    detailPage.classList.add('has-title');
    selectedMediaType = 'movie';
    selectedImdbId = imdb;
    selectedTitle = 'Movie';
    titleType.textContent = 'MOVIE';
    titleName.textContent = 'IMDb title';
    titleOverview.textContent = 'Streams are being retrieved for this IMDb ID.';
    titleYear.textContent = '';
    streamsPanel.hidden = false;
    streamsHeading.textContent = 'Streams';
    streamList.innerHTML = '<div class="panel-message">Finding available streams...</div>';
    await loadMovieStreams(selectionId);
}

if (imdbIdFromUrl && /^tt\d+$/.test(imdbIdFromUrl)) {
    loadMovieFromImdb(imdbIdFromUrl);
}


// Current daily trending movies and TV shows power the default-page background.
const detailPage = document.getElementById('detailPage');
const homeBackdropLayers = [
    document.getElementById('homeBackdropA'),
    document.getElementById('homeBackdropB')
];
const homeBackdropCaption = document.getElementById('homeBackdropCaption');
const homeBackdropTitle = document.getElementById('homeBackdropTitle');
let trendingBackdrops = [];
let trendingBackdropIndex = 0;
let activeHomeBackdropLayer = 0;
let homeBackdropInterval = null;

function showNextHomeBackdrop() {
    if (!trendingBackdrops.length) return;

    const trendingItem = trendingBackdrops[trendingBackdropIndex % trendingBackdrops.length];
    trendingBackdropIndex++;
    const path = trendingItem.path;

    const nextLayer = 1 - activeHomeBackdropLayer;
    const imageUrl = `https://image.tmdb.org/t/p/w1280${path}`;
    const preload = new Image();

    preload.onload = () => {
        const layer = homeBackdropLayers[nextLayer];
        layer.style.backgroundImage = `url("${imageUrl}")`;
        layer.classList.add('visible');
        homeBackdropLayers[activeHomeBackdropLayer].classList.remove('visible');
        activeHomeBackdropLayer = nextLayer;

        homeBackdropCaption.classList.remove('visible');
        window.setTimeout(() => {
            homeBackdropTitle.textContent = trendingItem.title || 'Trending now';
            homeBackdropCaption.classList.add('visible');
        }, 180);
    };
    preload.onerror = () => {
        if (trendingBackdropIndex < trendingBackdrops.length) showNextHomeBackdrop();
    };
    preload.src = imageUrl;
}

async function loadTrendingBackdrops() {
    try {
        const response = await fetch('/api/trending');
        if (!response.ok) throw new Error(`Trending lookup failed: HTTP ${response.status}`);
        const data = await response.json();
        trendingBackdrops = data.backdrops || [];
        if (!trendingBackdrops.length) return;

        // Start with a random point in the current daily trending list.
        trendingBackdropIndex = Math.floor(Math.random() * trendingBackdrops.length);
        showNextHomeBackdrop();
        if (homeBackdropInterval) clearInterval(homeBackdropInterval);
        homeBackdropInterval = setInterval(showNextHomeBackdrop, 8000);
    } catch (error) {
        console.error('Could not load trending background images:', error);
    }
}

if (!imdbIdFromUrl) loadTrendingBackdrops();
