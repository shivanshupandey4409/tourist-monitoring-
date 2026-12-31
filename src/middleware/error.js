// Central error handler (registered last in server.js)
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Server Error';

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON in request body';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body too large';
  } else if (err.name === 'CastError') {
    status = 404;
    message = 'Resource not found';
  } else if (err.code === 11000) {
    status = 400;
    message = 'Duplicate field value entered';
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((val) => val.message).join(', ');
  }

  if (status >= 500) console.error('Error:', err);

  res.status(status).json({
    success: false,
    // Don't leak internal error details in production
    error: status >= 500 && process.env.NODE_ENV === 'production' ? 'Server Error' : message
  });
};

export default errorHandler;
