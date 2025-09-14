'use strict';

const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const fs = require('fs').promises;
const path = require('path');
const router = express.Router();

class AuthManager {
    constructor(logger) {
        this.logger = logger;
        this.usersFilePath = path.join(__dirname, 'data', 'users.json');
        this.users = [];
        this.secretKey = process.env.JWT_SECRET || 'default_jwt_secret_key_change_in_production';
        this.tokenExpiration = '24h';
    }

    async initialize() {
        try {
            await this.loadUsers();
            
            // Create default admin if no users exist
            if (this.users.length === 0) {
                const defaultAdmin = {
                    id: '1',
                    username: 'admin',
                    password: await this.hashPassword('admin123'),
                    employeeId: 'ADMIN001',
                    role: 'admin',
                    createdAt: Date.now()
                };
                
                this.users.push(defaultAdmin);
                await this.saveUsers();
                this.logger.info('Created default admin account');
            }
            
            this.logger.info('Auth manager initialized successfully');
            return true;
        } catch (error) {
            this.logger.error('Failed to initialize auth manager:', error);
            return false;
        }
    }

    async loadUsers() {
        try {
            const data = await fs.readFile(this.usersFilePath, 'utf8');
            this.users = JSON.parse(data);
            this.logger.info(`Loaded ${this.users.length} users from storage`);
        } catch (error) {
            if (error.code === 'ENOENT') {
                this.logger.info('Users file not found, creating new users array');
                this.users = [];
                // Create the directory if it doesn't exist
                await fs.mkdir(path.dirname(this.usersFilePath), { recursive: true });
                await this.saveUsers();
            } else {
                this.logger.error('Error loading users:', error);
                throw error;
            }
        }
    }

    async saveUsers() {
        try {
            // Don't store plaintext passwords in logs
            const userCount = this.users.length;
            await fs.writeFile(this.usersFilePath, JSON.stringify(this.users, null, 2));
            this.logger.info(`Saved ${userCount} users to storage`);
            return true;
        } catch (error) {
            this.logger.error('Error saving users:', error);
            return false;
        }
    }

    async hashPassword(password) {
        const saltRounds = 10;
        return await bcrypt.hash(password, saltRounds);
    }

    async verifyPassword(password, hash) {
        return await bcrypt.compare(password, hash);
    }

    generateToken(user) {
        // Create token with user data, excluding password
        const { password, ...userData } = user;
        return jwt.sign(userData, this.secretKey, { expiresIn: this.tokenExpiration });
    }

    verifyToken(token) {
        try {
            return jwt.verify(token, this.secretKey);
        } catch (error) {
            this.logger.error('Token verification failed:', error.message);
            return null;
        }
    }

    async authenticate(username, password) {
        try {
            const user = this.users.find(u => u.username === username);
            
            if (!user) {
                this.logger.info(`Authentication failed: User ${username} not found`);
                return null;
            }
            
            const isPasswordValid = await this.verifyPassword(password, user.password);
            
            if (!isPasswordValid) {
                this.logger.info(`Authentication failed: Invalid password for user ${username}`);
                return null;
            }
            
            const token = this.generateToken(user);
            this.logger.info(`User ${username} authenticated successfully`);
            
            // Return user data and token
            const { password: _, ...userData } = user;
            return {
                user: userData,
                token
            };
        } catch (error) {
            this.logger.error('Authentication error:', error);
            return null;
        }
    }

    async createUser(userData) {
        try {
            // Check if username already exists
            if (this.users.some(user => user.username === userData.username)) {
                return {
                    success: false,
                    message: 'Username already exists'
                };
            }
            
            // Check if employeeId already exists
            if (this.users.some(user => user.employeeId === userData.employeeId)) {
                return {
                    success: false,
                    message: 'Employee ID already exists'
                };
            }
            
            const newUser = {
                id: Date.now().toString(),
                username: userData.username,
                password: await this.hashPassword(userData.password),
                employeeId: userData.employeeId,
                role: userData.role || 'user',
                createdAt: Date.now()
            };
            
            this.users.push(newUser);
            await this.saveUsers();
            
            // Don't return password
            const { password, ...userWithoutPassword } = newUser;
            
            this.logger.info(`Created new user: ${userData.username} with role: ${userData.role}`);
            return {
                success: true,
                user: userWithoutPassword
            };
        } catch (error) {
            this.logger.error('Error creating user:', error);
            return {
                success: false,
                message: 'Internal server error'
            };
        }
    }

    async updateUser(id, userData) {
        try {
            const userIndex = this.users.findIndex(user => user.id === id);
            
            if (userIndex === -1) {
                return {
                    success: false,
                    message: 'User not found'
                };
            }
            
            // Check for duplicate username if username is being changed
            if (userData.username && 
                userData.username !== this.users[userIndex].username && 
                this.users.some(user => user.username === userData.username)) {
                return {
                    success: false,
                    message: 'Username already exists'
                };
            }
            
            // Check for duplicate employeeId if it's being changed
            if (userData.employeeId && 
                userData.employeeId !== this.users[userIndex].employeeId && 
                this.users.some(user => user.employeeId === userData.employeeId)) {
                return {
                    success: false,
                    message: 'Employee ID already exists'
                };
            }
            
            // Update user data
            const updatedUser = {
                ...this.users[userIndex],
                ...userData,
                // Hash new password if provided
                password: userData.password 
                    ? await this.hashPassword(userData.password) 
                    : this.users[userIndex].password,
                updatedAt: Date.now()
            };
            
            this.users[userIndex] = updatedUser;
            await this.saveUsers();
            
            // Don't return password
            const { password, ...userWithoutPassword } = updatedUser;
            
            this.logger.info(`Updated user: ${updatedUser.username}`);
            return {
                success: true,
                user: userWithoutPassword
            };
        } catch (error) {
            this.logger.error('Error updating user:', error);
            return {
                success: false,
                message: 'Internal server error'
            };
        }
    }

    async deleteUser(id) {
        try {
            const userIndex = this.users.findIndex(user => user.id === id);
            
            if (userIndex === -1) {
                return {
                    success: false,
                    message: 'User not found'
                };
            }
            
            // Prevent deleting the last admin
            const deletingAdmin = this.users[userIndex].role === 'admin';
            const adminCount = this.users.filter(user => user.role === 'admin').length;
            
            if (deletingAdmin && adminCount <= 1) {
                return {
                    success: false,
                    message: 'Cannot delete the last admin user'
                };
            }
            
            const deletedUser = this.users[userIndex];
            this.users.splice(userIndex, 1);
            await this.saveUsers();
            
            this.logger.info(`Deleted user: ${deletedUser.username}`);
            return {
                success: true,
                message: 'User deleted successfully'
            };
        } catch (error) {
            this.logger.error('Error deleting user:', error);
            return {
                success: false,
                message: 'Internal server error'
            };
        }
    }

    async getUsers() {
        try {
            // Return users without passwords
            return this.users.map(({ password, ...user }) => user);
        } catch (error) {
            this.logger.error('Error getting users:', error);
            return [];
        }
    }

    authorizeRequest(rolesAllowed = ['admin']) {
        return (req, res, next) => {
            try {
                // Skip auth for webhook endpoint
                if (req.path === '/webhook') {
                    return next();
                }
                
                // Get token from header
                const authHeader = req.headers.authorization;
                if (!authHeader || !authHeader.startsWith('Bearer ')) {
                    return res.status(401).json({ error: 'No token provided' });
                }
                
                const token = authHeader.split(' ')[1];
                const decoded = this.verifyToken(token);
                
                if (!decoded) {
                    return res.status(401).json({ error: 'Invalid token' });
                }
                
                // Check if token is expired
                const now = Math.floor(Date.now() / 1000);
                if (decoded.exp && decoded.exp < now) {
                    return res.status(401).json({ error: 'Token expired' });
                }
                
                // Check if user has required role
                if (rolesAllowed.length > 0 && !rolesAllowed.includes(decoded.role)) {
                    this.logger.warn(`Unauthorized access attempt by user ${decoded.username} with role ${decoded.role}`);
                    return res.status(403).json({ error: 'Insufficient permissions' });
                }
                
                // Attach user data to request
                req.user = decoded;
                next();
            } catch (error) {
                this.logger.error('Authorization error:', error);
                res.status(500).json({ error: 'Authorization failed' });
            }
        };
    }

    // Middleware to check if the user is an admin
    isAdmin() {
        return (req, res, next) => {
            if (req.user && req.user.role === 'admin') {
                next();
            } else {
                res.status(403).json({ error: 'Admin privileges required' });
            }
        };
    }
}

// Create router function that sets up the auth routes
const createAuthRoutes = (logger) => {
    const authManager = new AuthManager(logger);
    
    // Initialize auth manager
    authManager.initialize().catch(error => {
        logger.error('Failed to initialize auth manager:', error);
    });
    
    // Login route
    router.post('/login', async (req, res) => {
        try {
            const { username, password } = req.body;
            
            if (!username || !password) {
                return res.status(400).json({ error: 'Username and password are required' });
            }
            
            const result = await authManager.authenticate(username, password);
            
            if (!result) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            
            res.json(result);
        } catch (error) {
            logger.error('Login error:', error);
            res.status(500).json({ error: 'Login failed' });
        }
    });
    
    // User management routes (admin only)
    // Get all users
    router.get('/users', authManager.authorizeRequest(['admin']), async (req, res) => {
        try {
            const users = await authManager.getUsers();
            res.json(users);
        } catch (error) {
            logger.error('Get users error:', error);
            res.status(500).json({ error: 'Failed to retrieve users' });
        }
    });
    
    // Create user
    router.post('/users', authManager.authorizeRequest(['admin']), async (req, res) => {
        try {
            const { username, password, employeeId, role } = req.body;
            
            if (!username || !password || !employeeId) {
                return res.status(400).json({ error: 'Username, password, and employee ID are required' });
            }
            
            const result = await authManager.createUser({
                username,
                password,
                employeeId,
                role: role || 'user'
            });
            
            if (!result.success) {
                return res.status(400).json({ error: result.message });
            }
            
            res.status(201).json(result);
        } catch (error) {
            logger.error('Create user error:', error);
            res.status(500).json({ error: 'Failed to create user' });
        }
    });
    
    // Update user
    router.put('/users/:id', authManager.authorizeRequest(['admin']), async (req, res) => {
        try {
            const { id } = req.params;
            const { username, password, employeeId, role } = req.body;
            
            const userData = {};
            if (username) userData.username = username;
            if (password) userData.password = password;
            if (employeeId) userData.employeeId = employeeId;
            if (role) userData.role = role;
            
            const result = await authManager.updateUser(id, userData);
            
            if (!result.success) {
                return res.status(400).json({ error: result.message });
            }
            
            res.json(result);
        } catch (error) {
            logger.error('Update user error:', error);
            res.status(500).json({ error: 'Failed to update user' });
        }
    });
    
    // Delete user
    router.delete('/users/:id', authManager.authorizeRequest(['admin']), async (req, res) => {
        try {
            const { id } = req.params;
            const result = await authManager.deleteUser(id);
            
            if (!result.success) {
                return res.status(400).json({ error: result.message });
            }
            
            res.json(result);
        } catch (error) {
            logger.error('Delete user error:', error);
            res.status(500).json({ error: 'Failed to delete user' });
        }
    });
    
    // User profile route
    router.get('/profile', authManager.authorizeRequest(['admin', 'user']), (req, res) => {
        res.json(req.user);
    });
    
    // Change own password
    router.post('/change-password', authManager.authorizeRequest(['admin', 'user']), async (req, res) => {
        try {
            const { currentPassword, newPassword } = req.body;
            
            if (!currentPassword || !newPassword) {
                return res.status(400).json({ error: 'Current password and new password are required' });
            }
            
            // Find the user
            const user = authManager.users.find(u => u.id === req.user.id);
            
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }
            
            // Verify current password
            const isPasswordValid = await authManager.verifyPassword(currentPassword, user.password);
            
            if (!isPasswordValid) {
                return res.status(401).json({ error: 'Current password is incorrect' });
            }
            
            // Update password
            const result = await authManager.updateUser(user.id, {
                password: newPassword
            });
            
            if (!result.success) {
                return res.status(400).json({ error: result.message });
            }
            
            res.json({ success: true, message: 'Password changed successfully' });
        } catch (error) {
            logger.error('Change password error:', error);
            res.status(500).json({ error: 'Failed to change password' });
        }
    });
    
    return {
        router,
        authManager
    };
};

module.exports = createAuthRoutes;