import app from "./server.js";
app.listen(process.env.PORT || 3000, process.env.HOST || "127.0.0.1");
