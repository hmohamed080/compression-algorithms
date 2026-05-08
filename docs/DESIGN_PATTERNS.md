# Required Design Patterns

Before introducing new logic in gui.py or algorithms/, re-check RULES.md and keep these patterns consistent with the architecture.

## 1. The Strategy Pattern (Algorithm Selection)
**Problem:** The GUI must dynamically switch between 7 different compression algorithms based on a user dropdown menu, without using brittle `if/elif/else` chains.

**Implementation:**
- `gui.py` must maintain a single "Strategy Dictionary" (e.g., `ALGORITHM_MAP`) at the top of the file.
- The dictionary keys are the exact strings from the GUI dropdown (e.g., `"Run-Length Encoding"`).
- The dictionary values are the imported function references (e.g., `run_length_encoding`).
- **Execution:** When the user clicks "Compress", the GUI simply calls `ALGORITHM_MAP[selected_dropdown_value](data)`.

## 2. Model-View-Controller (MVC) Separation
**Problem:** GUI code often gets tangled with math logic.
**Implementation:**
- **Model / Logic:** The `algorithms/` package. Knows nothing about Tkinter.
- **View:** The Tkinter Canvas/Frames. Knows nothing about compression math.
- **Controller:** The `compress_button_clicked()` function in `gui.py`. It reads the View, calls the Model, and updates the View.