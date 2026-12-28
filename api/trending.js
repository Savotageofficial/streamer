module.exports = async (req, res) => {
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const apiKey = process.env.TMDB_API_KEY;
    if (!apiKey) {
        console.error('TMDB_API_KEY is not configured');
        return res.status(500).json({ error: 'Trending service is not configured' });
    }

    try {
        const url = new URL('https://api.themoviedb.org/3/trending/all/day');
        url.searchParams.set('api_key', apiKey);
        url.searchParams.set('language', 'en-US');

        const response = await fetch(url);
        if (!response.ok) {
            console.error('TMDB trending request returned:', response.status);
            return res.status(502).json({ error: 'Trending titles provider failed' });
        }

        const data = await response.json();
        const backdrops = (data.results || [])
            .filter(item =>
                (item.media_type === 'movie' || item.media_type === 'tv') &&
                typeof item.backdrop_path === 'string' &&
                item.backdrop_path.length > 0
            )
            .map(item => ({
                path: item.backdrop_path,
                title: item.title || item.name || 'Trending now'
            }));

        res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
        return res.status(200).json({ backdrops });
    } catch (error) {
        console.error('Trending titles function failed:', error);
        return res.status(500).json({ error: 'Unable to load trending titles right now' });
    }
};