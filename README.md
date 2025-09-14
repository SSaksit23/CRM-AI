# AI CRM System

A full-stack AI-powered Customer Relationship Management system built with Node.js backend and React TypeScript frontend.

## Project Structure

```
AI CRM/
├── Back office/          # Backend Node.js server
│   ├── aiservices/      # AI-related services (Gemini, OpenAI)
│   ├── routes/          # API routes
│   ├── services/        # Business logic services
│   ├── config/          # Configuration files
│   ├── uploads/         # File uploads
│   └── ...
└── Front Office/        # Frontend React TypeScript app
    ├── src/
    │   ├── components/  # React components
    │   ├── pages/       # Page components
    │   ├── services/    # API services
    │   └── ...
    └── ...
```

## Features

### Backend Features
- **AI Integration**: Google Gemini AI and OpenAI integration
- **Product Management**: Advanced product handling with RAG system
- **Email Services**: Automated email handling
- **WebSocket Support**: Real-time communication
- **Image Processing**: Image upload and processing
- **Knowledge Management**: RAG-based knowledge system
- **User Authentication**: JWT-based authentication
- **Scheduler**: Task scheduling capabilities

### Frontend Features
- **Modern UI**: Material-UI and Ant Design components
- **TypeScript**: Full TypeScript support
- **Real-time Updates**: Socket.io integration
- **Responsive Design**: Mobile-friendly interface
- **Charts & Analytics**: Data visualization with Recharts
- **Authentication**: Secure user authentication

## Technology Stack

### Backend
- **Runtime**: Node.js
- **Framework**: Express.js
- **AI Services**: Google Gemini AI, OpenAI
- **Database**: Vector database with Pinecone
- **Authentication**: JWT
- **File Upload**: Multer
- **WebSocket**: Socket.io
- **Email**: Nodemailer
- **Logging**: Winston

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Create React App with CRACO
- **UI Libraries**: Material-UI, Ant Design
- **State Management**: React Context
- **HTTP Client**: Axios
- **Charts**: Recharts
- **WebSocket**: Socket.io-client
- **Styling**: Styled Components, CSS Modules

## Getting Started

### Prerequisites
- Node.js (v14 or higher)
- npm or yarn
- API keys for Google Gemini AI and OpenAI (optional)

### Backend Setup

1. Navigate to the backend directory:
```bash
cd "Back office"
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
Create a `.env` file in the `Back office` directory with:
```env
PINECONE_API_KEY=your_pinecone_api_key
GEMINI_API_KEY=your_gemini_api_key
OPENAI_API_KEY=your_openai_api_key
PORT=5000
```

4. Start the backend server:
```bash
npm start
# or for development
npm run dev
```

### Frontend Setup

1. Navigate to the frontend directory:
```bash
cd "Front Office"
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm start
```

4. Build for production:
```bash
npm run build
```

## API Endpoints

The backend provides various API endpoints for:
- `/api/products` - Product management
- `/api/ai` - AI services
- `/api/users` - User management
- `/api/messages` - Message handling
- `/api/chat` - Chat functionality
- `/api/email` - Email services
- `/api/images` - Image processing

## Configuration

### Backend Configuration
- Configuration files are located in `Back office/config/`
- Modify `fields.json`, `product_manager_config.json` as needed
- Upload configurations in respective folders

### Frontend Configuration
- Environment detection in `src/utils/env.ts`
- API endpoints configured in service files

## Deployment

### Production Build
1. Build the frontend:
```bash
cd "Front Office"
npm run build
```

2. Start the backend in production mode:
```bash
cd "Back office"
npm start
```

### Environment Variables
Ensure all required environment variables are set in production:
- API keys for AI services
- Database connections
- Email service credentials

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is private and proprietary.

## Support

For support and questions, please contact the development team.
