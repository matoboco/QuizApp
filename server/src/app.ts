import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { config } from './config';
import { authRouter } from './auth/auth.routes';
import { quizRouter } from './quiz/quiz.routes';
import { gameRouter } from './game/game.routes';
import { adminRouter } from './admin/admin.routes';
import { historyRouter } from './history/history.routes';
import { uploadRouter } from './upload/upload.routes';
import { errorMiddleware } from './middleware/error.middleware';

const app = express();

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------------------------------------------------------------------------
// Request logging middleware
// ---------------------------------------------------------------------------
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();

  // Once the response finishes, log method, url, status, and duration
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(
      `[http] ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`
    );
  });

  next();
});

// ---------------------------------------------------------------------------
// Rate limiting (placeholder)
// ---------------------------------------------------------------------------
// TODO: Add rate limiting middleware here.
// Example with express-rate-limit:
//
//   import rateLimit from 'express-rate-limit';
//   const limiter = rateLimit({
//     windowMs: 15 * 60 * 1000, // 15 minutes
//     max: 100,                 // limit each IP to 100 requests per window
//     standardHeaders: true,
//     legacyHeaders: false,
//   });
//   app.use('/api/', limiter);

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
const apiPrefix = `${config.basePath}/api`;

// A client that does not say which build it is was built before the app
// learned to update itself, and may be running from an index.html the browser
// cached back then. Make the browser drop its cache, so that at least the
// next page load gets the current build. Only on the calls every host page
// makes: uploads are fetched by <img>, which cannot send the header.
const dropStaleClientCache = (req: Request, res: Response, next: NextFunction) => {
  if (!req.get('x-client-build')) {
    res.setHeader('Clear-Site-Data', '"cache"');
  }
  next();
};
app.use(`${apiPrefix}/auth`, dropStaleClientCache);
app.use(`${apiPrefix}/quizzes`, dropStaleClientCache);
app.use(`${apiPrefix}/auth`, authRouter);
app.use(`${apiPrefix}/quizzes`, quizRouter);
app.use(`${apiPrefix}/games`, gameRouter);
app.use(`${apiPrefix}/admin`, adminRouter);
app.use(`${apiPrefix}/history`, historyRouter);
app.use(`${apiPrefix}/uploads`, uploadRouter);

// Health check
app.get(`${apiPrefix}/health`, (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// 404 handler - must come after all route registrations
// ---------------------------------------------------------------------------
app.use((_req: Request, res: Response) => {
  res.status(404).json({ success: false, error: 'Not found' });
});

// ---------------------------------------------------------------------------
// Error middleware - must be the last app.use()
// ---------------------------------------------------------------------------
app.use(errorMiddleware);

export default app;
