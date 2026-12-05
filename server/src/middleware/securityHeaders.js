
// Security headers sent with every API response, only returning JSON
export function securityHeaders(req, res, next) {
    // Prevents browser from guessing that a JSON reply is HTML or a script
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Keep our URLs within our site, don't share
    res.setHeader('Referrer-Policy', 'no-referrer');

    //Never show our responses inside another site's frame
    // X-Frame-Options covers older browsers while ancestors covers modern ones
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    next();
}