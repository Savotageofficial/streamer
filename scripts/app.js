// DOM references
const movieSearch = document.getElementById('movieSearch');
const movieDropdown = document.getElementById('movieDropdown');
const inputField = document.getElementById('userInput');
const submitButton = document.getElementById('submitBtn');
const searchInput = document.getElementById('streamSearch');
const streamList = document.getElementById('streamList');
const listHeader = document.getElementById('listHeader');
const selectionBar = document.getElementById('selectionBar');
const selectionName = document.getElementById('selectionName');
const seriesSelectors = document.getElementById('seriesSelectors');
const seasonSelect = document.getElementById('seasonSelect');

// Application state
const imdbId = new URLSearchParams(window.location.search).get('id');
let allStreams = [];
let activeHash = null;
let searchTimeout;
let searchRequestId = 0;
let selectedMediaType = null;
let selectedTmdbId = null;
let mediaSelectionId = 0;

// Selection and stream actions
function updateSelectionBar(stream) {
    activeHash = stream.infoHash;
    selectionName.textContent = stream.name || stream.title || stream.infoHash;
    selectionBar.classList.add('visible');
    document.body.classList.add('has-selection');
}

function clearSelection() {
    activeHash = null;
    selectionBar.classList.remove('visible');
    document.body.classList.remove('has-selection');
    selectionName.textContent = 'No stream selected';
    document.querySelectorAll('.stream.active').forEach(element => {
        element.classList.remove('active');
    });
}

function selectStream(stream, element) {
    updateSelectionBar(stream);
    document.querySelectorAll('.stream.active').forEach(active => {
        active.classList.remove('active');
    });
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

// Series season selection
function resetSeriesSelectors() {
    seasonSelect.innerHTML = '<option value="">Select season</option>';
    seasonSelect.disabled = true;
}

async function loadSeasons(tmdbId, selectionId) {
    seasonSelect.innerHTML = '<option value="">Loading seasons...</option>';
    seasonSelect.disabled = true;

    try {
        const response = await fetch(`/api/episodes?id=${encodeURIComponent(tmdbId)}`);
        if (!response.ok) throw new Error(`Season lookup failed: HTTP ${response.status}`);

        const data = await response.json();
        if (selectionId !== mediaSelectionId) return;

        seasonSelect.innerHTML = '<option value="">Select season</option>';
        for (const season of data.seasons || []) {
            const option = document.createElement('option');
            option.value = season.season_number;
            option.textContent = `${season.name || `Season ${season.season_number}`} (${season.episode_count} episodes)`;
            seasonSelect.appendChild(option);
        }

        seasonSelect.disabled = !data.seasons?.length;
        if (!data.seasons?.length) seasonSelect.innerHTML = '<option value="">No seasons available</option>';
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Failed to load seasons:', error);
        seasonSelect.innerHTML = '<option value="">Failed to load seasons</option>';
    }
}

seasonSelect.addEventListener('change', () => {
    mediaSelectionId++;
    clearSelection();
    allStreams = [];
    searchInput.value = '';
    searchInput.disabled = true;
    listHeader.textContent = 'Streams';
    streamList.textContent = seasonSelect.value
        ? 'Season selected. Press Load to retrieve its streams.'
        : 'Choose a season before loading series streams.';
});

// Movie and series search
movieSearch.addEventListener('input', () => {
    clearTimeout(searchTimeout);

    const query = movieSearch.value.trim();
    const requestId = ++searchRequestId;

    if (query.length < 2) {
        movieDropdown.innerHTML = '';
        movieDropdown.style.display = 'none';
        return;
    }

    movieDropdown.innerHTML = '<div class="movie-option">Searching...</div>';
    movieDropdown.style.display = 'block';
    searchTimeout = setTimeout(() => searchMovies(query, requestId), 300);
});

async function searchMovies(query, requestId) {
    try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!response.ok) throw new Error(`Search failed: HTTP ${response.status}`);

        const data = await response.json();
        if (requestId !== searchRequestId) return;

        renderMovieResults(data.results || []);
    } catch (error) {
        if (requestId !== searchRequestId) return;

        console.error('Movie and series search failed:', error);
        movieDropdown.innerHTML = '<div class="movie-option">Search failed. Try again.</div>';
        movieDropdown.style.display = 'block';
    }
}

function renderMovieResults(results) {
    movieDropdown.innerHTML = '';

    if (!results.length) {
        movieDropdown.innerHTML = '<div class="movie-option">No movies or series found.</div>';
        movieDropdown.style.display = 'block';
        return;
    }

    for (const item of results) {
        const isMovie = item.media_type === 'movie';
        const title = isMovie ? item.title : item.name;
        const releaseDate = isMovie ? item.release_date : item.first_air_date;
        const year = releaseDate ? releaseDate.slice(0, 4) : 'Year unknown';
        const type = isMovie ? 'Movie' : 'TV Series';

        const option = document.createElement('div');
        option.className = 'movie-option';

        const titleElement = document.createElement('div');
        titleElement.className = 'movie-title';
        titleElement.textContent = title;

        const metaElement = document.createElement('div');
        metaElement.className = 'movie-meta';
        metaElement.textContent = `${type} • ${year}`;

        option.append(titleElement, metaElement);
        option.addEventListener('click', () => selectMovie(item, title));
        movieDropdown.appendChild(option);
    }

    movieDropdown.style.display = 'block';
}

async function selectMovie(item, title) {
    searchRequestId++;
    const selectionId = ++mediaSelectionId;

    selectedMediaType = item.media_type;
    selectedTmdbId = item.media_type === 'tv' ? item.id : null;
    resetSeriesSelectors();
    seriesSelectors.hidden = item.media_type !== 'tv';

    // A new title invalidates any previously loaded stream list.
    clearSelection();
    allStreams = [];
    searchInput.value = '';
    searchInput.disabled = true;
    listHeader.textContent = 'Streams';
    streamList.textContent = item.media_type === 'tv'
        ? 'Choose a season before loading series streams.'
        : 'Ready to load movie streams.';
    inputField.value = 'Looking up IMDb ID...';
    inputField.disabled = true;

    movieSearch.value = title;
    movieDropdown.style.display = 'none';
    movieDropdown.innerHTML = '';

    if (item.media_type === 'tv') {
        loadSeasons(item.id, selectionId);
    }

    try {
        const params = new URLSearchParams({
            id: String(item.id),
            type: item.media_type
        });
        const response = await fetch(`/api/imdb?${params}`);
        if (!response.ok) throw new Error(`IMDb lookup failed: HTTP ${response.status}`);

        const data = await response.json();
        if (selectionId !== mediaSelectionId) return;

        if (!data.imdb_id) {
            inputField.value = '';
            alert('No IMDb ID was found for this title.');
            return;
        }

        inputField.value = data.imdb_id;
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Failed to retrieve IMDb ID:', error);
        inputField.value = '';
        alert('Could not retrieve the IMDb ID. Please try again.');
    } finally {
        if (selectionId === mediaSelectionId) inputField.disabled = false;
    }
}

document.addEventListener('click', event => {
    if (!event.target.closest('.movie-search')) {
        movieDropdown.style.display = 'none';
    }
});

// Stream retrieval, rendering, and filtering
async function fetchStreams(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);

        const data = await response.json();
        return data.streams || [];
    } catch (error) {
        console.error('Failed to fetch streams:', error);
        return [];
    }
}

function renderStreams(streams) {
    streamList.innerHTML = '';
    listHeader.textContent = `Streams (${streams.length}/${allStreams.length})`;

    if (!streams.length) {
        streamList.textContent = 'No matches';
        return;
    }

    for (const stream of streams) {
        const element = document.createElement('div');
        element.className = 'stream' + (stream.infoHash === activeHash ? ' active' : '');

        const name = document.createElement('div');
        name.className = 'name';
        name.textContent = stream.name;

        const title = document.createElement('div');
        title.className = 'title';
        title.textContent = stream.episodeLabel
            ? `${stream.episodeLabel} • ${stream.title || ''}`
            : stream.title;

        element.append(name, title);
        element.addEventListener('click', () => selectStream(stream, element));
        streamList.appendChild(element);
    }
}

function filterStreams() {
    const terms = searchInput.value.toLowerCase().split(/\s+/).filter(Boolean);
    const filteredStreams = allStreams.filter(stream => {
        const text = `${stream.name} ${stream.title}`.toLowerCase();
        return terms.every(term => text.includes(term));
    });

    renderStreams(filteredStreams);
}

searchInput.addEventListener('input', filterStreams);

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

// Load streams for the selected movie or the selected season of a series.
submitButton.addEventListener('click', async () => {
    if (submitButton.disabled) return;

    const id = inputField.value.trim();
    if (!/^tt\d+$/.test(id)) {
        streamList.textContent = 'Select a title or enter a valid IMDb ID.';
        return;
    }

    const selectionId = mediaSelectionId;
    let streams;

    if (selectedMediaType === 'tv') {
        if (!selectedTmdbId) {
            streamList.textContent = 'Choose a TV series from the search results first.';
            return;
        }

        if (seasonSelect.value === '') {
            streamList.textContent = 'Choose a season before loading series streams.';
            seasonSelect.focus();
            return;
        }
    }

    submitButton.disabled = true;
    clearSelection();
    allStreams = [];
    searchInput.value = '';
    searchInput.disabled = true;
    listHeader.textContent = 'Streams';
    streamList.textContent = selectedMediaType === 'tv'
        ? 'Loading streams for every episode in this season...'
        : 'Loading streams...';

    try {
        if (selectedMediaType === 'tv') {
            streams = await fetchSeasonStreams(id, selectedTmdbId, seasonSelect.value, selectionId);
        } else {
            const url = `https://torrentio.strem.fun/stream/movie/${encodeURIComponent(id)}.json`;
            streams = await fetchStreams(url);
        }

        if (selectionId !== mediaSelectionId) return;
        allStreams = streams;
        searchInput.disabled = !streams.length;

        if (!streams.length) {
            listHeader.textContent = 'Streams (0)';
            streamList.textContent = 'No streams found';
            return;
        }

        renderStreams(allStreams);
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Failed to load season streams:', error);
        streamList.textContent = 'Could not load this season. Please try again.';
    } finally {
        submitButton.disabled = false;
    }
});

// Support direct movie links such as ?id=tt1234567.
if (imdbId && /^tt\d+$/.test(imdbId)) {
    inputField.value = imdbId;
    setTimeout(() => submitButton.click(), 100);
}
