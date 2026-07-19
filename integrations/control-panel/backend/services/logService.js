const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const os = require('os');
const { formatLogMessage } = require('../utils/logMessage');

const MAX_LOG_FILE_BYTES = Math.max(1024 * 1024, Number(process.env.LOG_MAX_FILE_BYTES) || 8 * 1024 * 1024);
const MAX_TOTAL_LOG_BYTES = Math.max(MAX_LOG_FILE_BYTES, Number(process.env.LOG_MAX_TOTAL_BYTES) || 50 * 1024 * 1024);

class LogService extends EventEmitter {
  constructor() {
    super();
    this.logsDir = this.getLogsDirectory();
    this.ensureLogsDirectory();
  }

  getLogsDirectory() {
    // 检查是否在Electron环境中
    if (process.versions && process.versions.electron) {
      // 在Electron中，使用用户数据目录
      const { app } = require('electron');
      if (app && app.getPath) {
        return path.join(app.getPath('userData'), 'logs');
      }
    }
    
    // 检查是否有环境变量指定日志目录
    if (process.env.LOG_DIR) {
      return path.resolve(process.env.LOG_DIR);
    }
    
    // 开发环境或非Electron环境，使用相对路径
    if (process.env.NODE_ENV === 'development') {
      return path.join(__dirname, '../logs');
    }
    
    // 生产环境，使用用户主目录下的应用数据文件夹
    const appName = 'control-panel';
    if (process.platform === 'win32') {
      return path.join(os.homedir(), 'AppData', 'Local', appName, 'logs');
    } else if (process.platform === 'darwin') {
      return path.join(os.homedir(), 'Library', 'Application Support', appName, 'logs');
    } else {
      return path.join(os.homedir(), '.local', 'share', appName, 'logs');
    }
  }

  ensureLogsDirectory() {
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
    }
  }

  log(level, module, message) {
    const timestamp = new Date().toISOString();
    const normalizedMessage = formatLogMessage(message);
    const logEntry = {
      timestamp,
      level,
      module,
      message: normalizedMessage
    };

    const formattedLog = `[${timestamp}] [${level}] [${module}] ${normalizedMessage}\n`;
    
    const today = new Date().toISOString().split('T')[0];
    const logFile = path.join(this.logsDir, `${today}.log`);
    
    try {
      this.rotateLogFile(logFile, Buffer.byteLength(formattedLog, 'utf8'));
      fs.appendFileSync(logFile, formattedLog);
    } catch (error) {
      try { console.error(`[LogService] ${error?.message || String(error)}`); } catch (_) {}
    }

    try { this.emit('newLog', logEntry); } catch (_) {}
  }

  rotateLogFile(logFile, incomingBytes) {
    if (!fs.existsSync(logFile)) return;
    const size = fs.statSync(logFile).size;
    if (size + incomingBytes <= MAX_LOG_FILE_BYTES) return;
    const rotated = `${logFile}.1`;
    if (fs.existsSync(rotated)) fs.unlinkSync(rotated);
    fs.renameSync(logFile, rotated);
  }

  error(module, message) {
    this.log('ERROR', module, message);
  }

  warn(module, message) {
    this.log('WARN', module, message);
  }

  info(module, message) {
    this.log('INFO', module, message);
  }

  debug(module, message) {
    this.log('DEBUG', module, message);
  }

  getLogFiles() {
    const files = fs.readdirSync(this.logsDir)
      .filter(file => file.endsWith('.log'))
      .map(filename => {
        const filePath = path.join(this.logsDir, filename);
        const stats = fs.statSync(filePath);
        return {
          filename,
          size: stats.size,
          date: filename.replace('.log', ''),
          lastModified: stats.mtime.toISOString()
        };
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    
    return files;
  }

  getLogFilePath(filename) {
    return path.join(this.logsDir, filename);
  }

  cleanOldLogs(daysToKeep = 7) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const files = fs.readdirSync(this.logsDir);
      files.forEach(filename => {
        if (!/\.log(?:\.1)?$/.test(filename)) return;
        const filePath = path.join(this.logsDir, filename);
        const fileDate = new Date(filename.replace(/\.log(?:\.1)?$/, ''));
        if (Number.isFinite(fileDate.getTime()) && fileDate < cutoffDate) fs.unlinkSync(filePath);
      });

      const remaining = fs.readdirSync(this.logsDir)
        .filter((filename) => /\.log(?:\.1)?$/.test(filename))
        .map((filename) => {
          const filePath = path.join(this.logsDir, filename);
          const stat = fs.statSync(filePath);
          return { filePath, size: stat.size, mtimeMs: stat.mtimeMs };
        })
        .sort((a, b) => a.mtimeMs - b.mtimeMs);
      let total = remaining.reduce((sum, file) => sum + file.size, 0);
      for (const file of remaining) {
        if (total <= MAX_TOTAL_LOG_BYTES) break;
        fs.unlinkSync(file.filePath);
        total -= file.size;
      }
    } catch (error) {
      try { console.error(`[LogService] cleanup failed: ${error?.message || String(error)}`); } catch (_) {}
    }
  }
}

module.exports = new LogService();
