const path = require('path');

module.exports = {
  devServer: (devServerConfig, { env, paths, proxy, allowedHost }) => {
    // ใช้ PORT จาก environment variable หรือ default เป็น 2999
    const PORT = process.env.PORT || 2999;
    
    // แก้ไข allowedHosts issue
    devServerConfig.allowedHosts = 'all';
    devServerConfig.host = 'localhost';
    devServerConfig.port = PORT; // ใช้ PORT จาก env
    
    // WebSocket configuration - เปลี่ยนจาก wss เป็น ws สำหรับ localhost
    devServerConfig.client = {
      webSocketURL: {
        hostname: 'localhost',
        pathname: '/ws',
        port: PORT, // ใช้ PORT เดียวกัน
        protocol: 'ws' // เปลี่ยนจาก 'wss' เป็น 'ws' สำหรับ localhost
      }
    };
    
    // Proxy configuration - แก้ไข target port
    devServerConfig.proxy = {
      '/api': {
        target: `http://localhost:${PORT}`, // ใช้ PORT จาก env
        changeOrigin: true,
        secure: false,
        logLevel: 'debug'
      },
      '/socket.io': {
        target: `http://localhost:${PORT}`, // ใช้ PORT จาก env
        changeOrigin: true,
        ws: true
      }
    };
    
    // Other configurations
    devServerConfig.historyApiFallback = true;
    devServerConfig.hot = true;
    devServerConfig.liveReload = false;
    devServerConfig.open = false;
    devServerConfig.headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'X-Requested-With, content-type, Authorization'
    };
    
    return devServerConfig;
  },
  
  webpack: {
    configure: (webpackConfig, { env, paths }) => {
      // แก้ไข webpack configuration สำหรับ development
      if (env === 'development') {
        webpackConfig.devtool = 'eval-source-map';
        
        // แก้ไข resolve fallbacks
        webpackConfig.resolve.fallback = {
          ...webpackConfig.resolve.fallback,
          "path": require.resolve("path-browserify"),
          "os": require.resolve("os-browserify/browser"),
          "crypto": require.resolve("crypto-browserify"),
          "buffer": require.resolve("buffer"),
          "stream": require.resolve("stream-browserify"),
          "util": require.resolve("util"),
          "url": require.resolve("url"),
          "assert": require.resolve("assert")
        };
      }
      
      return webpackConfig;
    }
  }
};