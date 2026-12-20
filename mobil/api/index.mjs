// Vercel işlevi: /api ve /health istekleri Express uygulamasına gider.
// logic.js burada açıkça içe aktarılır ki paketleyici onu işlevin içine koysun.
import "../logic.js";

import { app } from "../../backend/src/serverless.js";

export default app;
