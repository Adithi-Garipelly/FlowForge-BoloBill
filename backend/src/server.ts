import 'dotenv/config';
import { createApiApp } from './app.ts';

const port = Number(process.env.BACKEND_PORT || process.env.PORT || 4000);
const app = createApiApp();

app.listen(port, '0.0.0.0', () => {
  console.log(`Bolo Bill backend API listening on http://0.0.0.0:${port}`);
});
