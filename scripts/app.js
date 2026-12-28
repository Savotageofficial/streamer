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
const episodeSelect = document.getElementById('episodeSelect');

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

// Series season and episode selection
function resetSeriesSelectors() {
    seasonSelect.innerHTML = '<option value="">Select season</option>';
    episodeSelect.innerHTML = '<option value="">Select episode</option>';
    seasonSelect.disabled = true;
    episodeSelect.disabled = true;
}

async function loadSeasons(tmdbId, selectionId) {
    seasonSelect.innerHTML = '<option value="">Loading seasons...</option>';
    seasonSelect.disabled = true;
    episodeSelect.innerHTML = '<option value="">Select episode</option>';
    episodeSelect.disabled = true;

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
        if (!data.seasons?.length) {
            seasonSelect.innerHTML = '<option value="">No seasons available</option>';
        }
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Failed to load seasons:', error);
        seasonSelect.innerHTML = '<option value="">Failed to load seasons</option>';
    }
}

async function loadEpisodes(tmdbId, seasonNumber, selectionId) {
    episodeSelect.disabled = true;
    episodeSelect.innerHTML = '<option value="">Loading episodes...</option>';

    try {
        const params = new URLSearchParams({
            id: String(tmdbId),
            season: String(seasonNumber)
        });
        const response = await fetch(`/api/episodes?${params}`);
        if (!response.ok) throw new Error(`Episode lookup failed: HTTP ${response.status}`);

        const data = await response.json();
        if (selectionId !== mediaSelectionId || seasonSelect.value !== String(seasonNumber)) return;

        episodeSelect.innerHTML = '<option value="">Select episode</option>';

        for (const episode of data.episodes || []) {
            const option = document.createElement('option');
            option.value = episode.episode_number;
            option.textContent = `Episode ${episode.episode_number} — ${episode.name || 'Untitled'}`;
            episodeSelect.appendChild(option);
        }

        episodeSelect.disabled = !data.episodes?.length;
        if (!data.episodes?.length) {
            episodeSelect.innerHTML = '<option value="">No episodes available</option>';
        }
    } catch (error) {
        if (selectionId !== mediaSelectionId) return;
        console.error('Failed to load episodes:', error);
        episodeSelect.innerHTML = '<option value="">Failed to load episodes</option>';
    }
}

seasonSelect.addEventListener('change', () => {
    episodeSelect.innerHTML = '<option value="">Select episode</option>';
    episodeSelect.disabled = true;

    if (selectedTmdbId && seasonSelect.value !== '') {
        loadEpisodes(selectedTmdbId, seasonSelect.value, mediaSelectionId);
    }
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
    streamList.textContent = 'Select a season and episode to load series streams.';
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
        title.textContent = stream.title;

        element.append(name, title);
        element.addEventListener('click', () => selectStream(stream, element));
        streamList.appendChild(element);
    }
}

function filterStreams() {
    const terms = searchInput.value.toLowerCase().split(/\\s+/).filter(Boolean);
    const filteredStreams = allStreams.filter(stream => {
        const text = `${stream.name} ${stream.title}`.toLowerCase();
        return terms.every(term => text.includes(term));
    });

    renderStreams(filteredStreams);
}

searchInput.addEventListener('input', filterStreams);

// Load streams for the selected movie or series episode
submitButton.addEventListener('click', async () => {
    if (submitButton.disabled) return;

    const id = inputField.value.trim();
    if (!/^tt\\d+$/.test(id)) {
        streamList.textContent = 'Select a title or enter a valid IMDb ID.';
        return;
    }

    let url;

    if (selectedMediaType === 'tv') {
        const season = seasonSelect.value;
        const episode = episodeSelect.value;

        if (!selectedTmdbId) {
            streamList.textContent = 'Choose a TV series from the search results first.';
            return;
        }

        if (season === '') {
            streamList.textContent = 'Choose a season before loading series streams.';
            seasonSelect.focus();
            return;
        }

        if (episode === '') {
            streamList.textContent = 'Choose an episode before loading series streams.';
            episodeSelect.focus();
            return;
        }

        url = `https://torrentio.strem.fun/stream/series/${encodeURIComponent(id)}:${encodeURIComponent(season)}:${encodeURIComponent(episode)}.json`;
    } else {
        url = `https://torrentio.strem.fun/stream/movie/${encodeURIComponent(id)}.json`;
    }

    submitButton.disabled = true;
    clearSelection();
    allStreams = [];
    searchInput.value = '';
    searchInput.disabled = true;
    listHeader.textContent = 'Streams';
    streamList.textContent = 'Loading streams...';

    try {
        const streams = await fetchStreams(url);
        allStreams = streams;
        searchInput.disabled = !streams.length;

        if (!streams.length) {
            listHeader.textContent = 'Streams (0)';
            streamList.textContent = 'No streams found';
            return;
        }

        renderStreams(allStreams);
    } finally {
        submitButton.disabled = false;
    }
});

// Support direct movie links such as ?id=tt1234567.
if (imdbId && /^tt\\d+$/.test(imdbId)) {
    inputField.value = imdbId;
    setTimeout(() => submitButton.click(), 100);
}
