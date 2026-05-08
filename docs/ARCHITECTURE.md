# System Architecture: Multimedia Compression App

## 0. Living Specs
RULES.md is the authoritative guide for AI collaboration and workflow. If anything here conflicts with RULES.md, pause and clarify before coding.

## 1. Folder Structure
The project uses a modular design to allow parallel development and prevent Git merge conflicts.

Multimedia_Compression_Project/
├── gui.py                  # Presentation Layer
├── RULES.md                # AI Coding Constraints
├── ARCHITECTURE.md         # System Blueprint
└── algorithms/             # Logic Layer (Package)
    ├── __init__.py         
    ├── simple_repetition.py
    ├── rle.py              
    ├── pattern_substitution.py
    ├── shannon_fano.py     
    ├── huffman.py          
    ├── arithmetic_coding.py
    └── lzw.py              

## 2. Layer Definitions

### Presentation Layer (`gui.py`)
- **Framework:** Tkinter (stdlib).
- **Responsibilities:** 
  - Provide a text box for the user to manually type or paste text.
  - Provide a "Upload File" button as an alternative way to load text.
  - Provide a dropdown menu to select the active algorithm.
  - Import the selected algorithm from the `algorithms/` package.
  - Pass the string from the text box/file to the algorithm.
  - Calculate Compression Ratio: `original_size / compressed_size`.
  - Display "Before" and "After" metrics visually to the user.
- **Constraint:** Zero compression logic should exist in this file.

### Logic Layer (`algorithms/`)
- **Responsibilities:** Mathematical execution of the lossless compression algorithms.
- **The Core Contract (API):** Every single algorithm file MUST contain a main encoding function that adheres to this exact signature:
  - **Input:** A single raw string `data: str`.
  - **Output:** A strict 3-item tuple: `(compressed_data, original_size, compressed_size)` with explicit size units (bits or bytes).

## 3. Team Collaboration Workflow
- **Algorithms:** Assigned individually. Developer A edits file A; Developer B edits file B. (Asynchronous GitHub pushes).
- **GUI Integration:** Developed collaboratively using VS Code Live Share once the algorithms are stable.