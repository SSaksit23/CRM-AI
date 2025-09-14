'use strict';

const DISABLE_AUTH = true;

const authMiddleware = (authManager) => {
   return (req, res, next) => {
       if (DISABLE_AUTH) {
           return next();
       }

       const skipPaths = [
           '/webhook',
           '/api/auth/login',
           '/login.html',
           '/login',
           '/',
           '/index.html',
           '/api/products/urls',
           '/api/product-images/config'
       ];

       const staticExtensions = ['.js', '.css', '.png', '.jpg', '.jpeg', '.svg', '.ico', '.html', '.map'];
       const isStaticFile = staticExtensions.some(ext => req.path.endsWith(ext));
       

       if (skipPaths.includes(req.path) || isStaticFile) {
           return next();
       }

       const reactRoutes = ['/chat', '/users', '/products', '/ai-config', '/dashboard'];
       const isReactRoute = reactRoutes.some(route => req.path.startsWith(route));
       
       if (isReactRoute && req.method === 'GET') {
           let token = null;
           const authHeader = req.headers.authorization;
           if (authHeader && authHeader.startsWith('Bearer ')) {
               token = authHeader.split(' ')[1];
           }
           if (!token && req.headers.cookie) {
               const cookies = req.headers.cookie.split(';').map(cookie => cookie.trim());
               const authCookie = cookies.find(cookie => cookie.startsWith('auth_token='));
               if (authCookie) {
                   token = authCookie.split('=')[1];
               }
           }
           
           if (!token) {
               return next();
           }
           
           const decoded = authManager.verifyToken(token);
           if (decoded) {
               req.user = decoded;
           }
           
           return next();
       }
       
       // For API endpoints, require authentication
       if (req.path.startsWith('/api/') && req.path !== '/api/auth/login') {
           let token = null;
           
           // Get token from Authorization header
           const authHeader = req.headers.authorization;
           if (authHeader && authHeader.startsWith('Bearer ')) {
               token = authHeader.split(' ')[1];
           }
           
           // Get token from cookie as fallback
           if (!token && req.headers.cookie) {
               const cookies = req.headers.cookie.split(';').map(cookie => cookie.trim());
               const authCookie = cookies.find(cookie => cookie.startsWith('auth_token='));
               if (authCookie) {
                   token = authCookie.split('=')[1];
               }
           }
           
           if (!token && req.query.token) {
               token = req.query.token;
           }
           
           if (!token) {
               return res.status(401).json({ 
                   error: 'Authentication required',
                   code: 'NO_TOKEN'
               });
           }

           const decoded = authManager.verifyToken(token);
           
           if (!decoded) {
               return res.status(401).json({ 
                   error: 'Invalid token',
                   code: 'INVALID_TOKEN'
               });
           }
           
           const now = Math.floor(Date.now() / 1000);
           if (decoded.exp && decoded.exp < now) {
               return res.status(401).json({ 
                   error: 'Token expired',
                   code: 'TOKEN_EXPIRED'
               });
           }
           
           req.user = decoded;
           return next();
       }
       
       next();
   };
};

module.exports = authMiddleware;
