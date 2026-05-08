# Compression Lab 🚀

Compression Lab is a powerful, interactive full-stack application that allows you to test, analyze, and benchmark various lossless data compression algorithms. It provides a clean backend API, a desktop GUI, and a modern Next.js web interface to visualize compression processes in real-time.

## ✨ Features

- **Multiple Algorithms Support:** Includes Simple Repetition, Run-Length Encoding, Pattern Substitution, Shannon-Fano, Huffman Coding, Arithmetic Coding, and LZW.
- **Modern Web Interface:** A sleek frontend built with Next.js and Tailwind CSS for seamless user interaction.
- **Desktop Application:** Includes a professional Graphical User Interface (GUI) built with Python.
- **Real-Time Benchmarking:** Compare the original and compressed sizes instantly.
- **Performance Metrics:** View execution time (in milliseconds) and the compression ratio.
- **Trace & Visibility:** Detailed visibility into the internal logic, frequency tables, and tree encoding.

## 🛠️ Installation & Setup

### 1. Clone the repository
```bash
git clone https://github.com/your-username/Compression.git
cd Compression
```

### 2. Python Backend & GUI Setup
Ensure Python 3.7+ is installed.
To run the Desktop GUI (no external dependencies required):
```bash
python gui.py
```
To run the API server, install the requirements first:
```bash
pip install -r requirements-api.txt
python api.py
```

### 3. Next.js Web Interface Setup
Ensure Node.js is installed. Navigate to the landing directory and start the development server:
```bash
cd landing
npm install
npm run dev
```

## 📂 Project Structure

```text
Compression/
├── landing/                # Next.js web frontend interface
├── algorithms/             # Core directory containing different compression algorithms
│   ├── huffman.py          # Huffman Coding logic
│   ├── lzw.py              # LZW encoding logic
│   └── ...                 # Other algorithms
├── docs/                   # Professional documentation (Architecture, Design Patterns, etc.)
├── tests/                  # Automated tests to ensure algorithm reliability
├── api.py                  # Backend API server
├── gui.py                  # Main entry point containing the Desktop UI logic
└── requirements-api.txt    # Python dependencies for the API
```

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/your-username/Compression/issues) if you want to contribute.

## 📝 License

This project is open-source and available under the [MIT License](LICENSE).
