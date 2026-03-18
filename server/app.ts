import express from 'express';
import cors from 'cors';
import path from 'path';
import accessoryGenRouter from './routes/accessoryGen';
import configRouter from './routes/config';
import avatarRouter from './routes/avatar';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// 静态文件服务（配件模型）
app.use('/models', express.static(path.join(__dirname, '..', 'client', 'public', 'models')));

// API 路由
app.use('/api/accessory-gen', accessoryGenRouter);
app.use('/api/config', configRouter);
app.use('/api/avatar', avatarRouter);

app.listen(PORT, () => {
  console.log(`KOL Server running on http://localhost:${PORT}`);
});
