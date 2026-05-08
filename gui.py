"""Tkinter presentation layer for the Compression Lab app.

This module owns UI, file loading, algorithm selection, timing, and metric
display. Compression math belongs only in the algorithms package.
"""

from __future__ import annotations

import importlib
import queue
import threading
import time
import tkinter as tk
from tkinter import filedialog, messagebox
from tkinter import ttk
from typing import Any, Callable


AlgorithmFunction = Callable[[str], tuple[Any, int, int]]


PAPER = "#F3F1EA"
INK = "#2A2720"
PANEL = "#E5E2D8"
RULE = "#AAA59A"
COMPRESS = "#C84D37"
BIT = "#C99A2E"
REGISTER = "#4F8E68"
TRACE = "#7860A8"
MUTED = "#6D675D"
DISABLED = "#CFCABF"


ALGORITHM_IMPORTS = {
    "Simple Repetition": ("algorithms.simple_repetition", "simple_repetition_encode"),
    "Run-Length Encoding": ("algorithms.rle", "rle_encode"),
    "Pattern Substitution": ("algorithms.pattern_substitution", "pattern_substitution_encode"),
    "Shannon-Fano": ("algorithms.shannon_fano", "shannon_fano_encode"),
    "Huffman Coding": ("algorithms.huffman", "huffman_encode"),
    "Arithmetic Coding": ("algorithms.arithmetic_coding", "arithmetic_encode"),
    "LZW": ("algorithms.lzw", "lzw_encode"),
}


def _load_algorithm(module_name: str, function_name: str) -> AlgorithmFunction:
    module = importlib.import_module(module_name)
    function = getattr(module, function_name)
    if not callable(function):
        raise TypeError(f"{function_name} is not callable")
    return function


def _unavailable_algorithm(name: str, import_error: Exception) -> AlgorithmFunction:
    def unavailable(_: str) -> tuple[Any, int, int]:
        raise NotImplementedError(
            f"{name} is not ready yet. Expected import failed: {import_error}"
        )

    return unavailable


def build_algorithm_map() -> dict[str, AlgorithmFunction]:
    algorithm_map: dict[str, AlgorithmFunction] = {}
    for label, (module_name, function_name) in ALGORITHM_IMPORTS.items():
        try:
            algorithm_map[label] = _load_algorithm(module_name, function_name)
        except (ImportError, AttributeError, TypeError) as exc:
            algorithm_map[label] = _unavailable_algorithm(label, exc)
    return algorithm_map


ALGORITHM_MAP = build_algorithm_map()


class CompressionLabApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Compression Lab")
        self.geometry("1180x780")
        self.minsize(980, 700)
        self.configure(bg=PAPER)

        self.selected_algorithm = tk.StringVar(value="Huffman Coding")
        self.status_text = tk.StringVar(value="Ready")
        self.result_queue: queue.Queue[tuple[str, Any]] = queue.Queue()
        self.loading_window: tk.Toplevel | None = None
        self.compress_started_at = 0.0

        self._configure_style()
        self._build_layout()

    def _configure_style(self) -> None:
        style = ttk.Style(self)
        style.theme_use("clam")
        style.configure(
            "Lab.TCombobox",
            fieldbackground=PAPER,
            background=PANEL,
            foreground=INK,
            bordercolor=INK,
            lightcolor=INK,
            darkcolor=INK,
            arrowcolor=INK,
            padding=8,
        )
        style.map(
            "Lab.TCombobox",
            fieldbackground=[("readonly", PAPER)],
            selectbackground=[("readonly", PAPER)],
            selectforeground=[("readonly", INK)],
        )

    def _build_layout(self) -> None:
        self.grid_columnconfigure(0, weight=1)
        self.grid_rowconfigure(2, weight=1)

        self._build_nav()
        self._build_hero()
        self._build_workbench()

    def _build_nav(self) -> None:
        nav = tk.Frame(self, bg=PAPER, highlightbackground=RULE, highlightthickness=1)
        nav.grid(row=0, column=0, sticky="ew")
        nav.grid_columnconfigure(1, weight=1)

        logo = tk.Canvas(nav, width=34, height=34, bg=PAPER, highlightthickness=0)
        logo.grid(row=0, column=0, padx=(28, 10), pady=14)
        self._draw_logo(logo)

        tk.Label(
            nav,
            text="COMPRESSION LAB",
            bg=PAPER,
            fg=INK,
            font=("Arial", 16, "bold"),
        ).grid(row=0, column=1, sticky="w")

        links = tk.Frame(nav, bg=PAPER)
        links.grid(row=0, column=2, padx=24)
        for text in ("ALGORITHMS", "BENCHMARK", "DOCS"):
            tk.Label(
                links,
                text=text,
                bg=PAPER,
                fg=INK,
                font=("Arial", 10, "bold"),
            ).pack(side="left", padx=18)

        tk.Button(
            nav,
            text="OPEN LAB",
            bg=COMPRESS,
            fg=PAPER,
            activebackground=INK,
            activeforeground=PAPER,
            bd=1,
            relief="solid",
            font=("Arial", 10, "bold"),
            command=self._focus_input,
            padx=16,
            pady=7,
        ).grid(row=0, column=3, padx=(0, 28))

    def _build_hero(self) -> None:
        hero = tk.Frame(self, bg=PAPER, highlightbackground=RULE, highlightthickness=1)
        hero.grid(row=1, column=0, sticky="ew")
        hero.grid_columnconfigure(0, weight=1)
        hero.grid_columnconfigure(1, weight=1)

        copy = tk.Frame(hero, bg=PAPER)
        copy.grid(row=0, column=0, sticky="nsew", padx=(28, 8), pady=28)

        tk.Label(
            copy,
            text="Lossless compression\nfor reviewers,\ninstructors, & developers",
            bg=PAPER,
            fg=INK,
            justify="left",
            font=("Georgia", 32),
        ).pack(anchor="w")

        tk.Label(
            copy,
            text=(
                "Compare algorithms with visible input, output, size delta, "
                "ratio, execution time, and trace notes."
            ),
            bg=PAPER,
            fg=INK,
            justify="left",
            wraplength=520,
            font=("Arial", 14),
        ).pack(anchor="w", pady=(14, 22))

        actions = tk.Frame(copy, bg=PAPER)
        actions.pack(anchor="w")
        tk.Button(
            actions,
            text="START COMPRESSING",
            bg=COMPRESS,
            fg=PAPER,
            activebackground=INK,
            activeforeground=PAPER,
            bd=1,
            relief="solid",
            font=("Arial", 10, "bold"),
            padx=18,
            pady=9,
            command=self._focus_input,
        ).pack(side="left")
        tk.Label(
            actions,
            text="INSPECT THE TRACE",
            bg=PAPER,
            fg=INK,
            font=("Arial", 10, "bold"),
        ).pack(side="left", padx=26)

        illustration = tk.Canvas(
            hero,
            width=560,
            height=300,
            bg=PAPER,
            highlightthickness=0,
        )
        illustration.grid(row=0, column=1, sticky="e", padx=(0, 18), pady=10)
        self._draw_machine_illustration(illustration)

        proof = tk.Frame(hero, bg=PAPER)
        proof.grid(row=1, column=0, columnspan=2, sticky="ew")
        proof.grid_columnconfigure((0, 1, 2, 3), weight=1)
        proof_items = (
            ("7", "algorithm slots"),
            ("ratio", "before / after comparison"),
            ("time", "execution benchmark"),
            ("trace", "logic visibility"),
        )
        for column, (value, label) in enumerate(proof_items):
            cell = tk.Frame(proof, bg=PAPER, highlightbackground=RULE, highlightthickness=1)
            cell.grid(row=0, column=column, sticky="ew")
            tk.Label(
                cell,
                text=value,
                bg=PAPER,
                fg=INK,
                font=("Arial", 21, "bold"),
            ).pack(anchor="w", padx=20, pady=(14, 1))
            tk.Label(
                cell,
                text=label,
                bg=PAPER,
                fg=MUTED,
                font=("Arial", 10),
            ).pack(anchor="w", padx=20, pady=(0, 14))

    def _build_workbench(self) -> None:
        workbench = tk.Frame(self, bg=PAPER, highlightbackground=INK, highlightthickness=1)
        workbench.grid(row=2, column=0, sticky="nsew", padx=28, pady=22)
        workbench.grid_columnconfigure(1, weight=1)
        workbench.grid_rowconfigure(1, weight=1)

        rail = tk.Frame(workbench, bg=PANEL, highlightbackground=INK, highlightthickness=1)
        rail.grid(row=0, column=0, rowspan=3, sticky="nsew")

        tk.Label(
            rail,
            text="INPUT SOURCE",
            bg=PANEL,
            fg=INK,
            font=("Arial", 9, "bold"),
        ).pack(anchor="w", padx=16, pady=(16, 8))

        tk.Button(
            rail,
            text="Upload File",
            bg=PAPER,
            fg=INK,
            activebackground=DISABLED,
            bd=1,
            relief="solid",
            font=("Arial", 10, "bold"),
            command=self._upload_file,
            padx=14,
            pady=8,
        ).pack(fill="x", padx=16, pady=(0, 8))

        tk.Label(
            rail,
            text="ALGORITHM",
            bg=PANEL,
            fg=INK,
            font=("Arial", 9, "bold"),
        ).pack(anchor="w", padx=16, pady=(14, 8))

        algorithm_picker = ttk.Combobox(
            rail,
            values=list(ALGORITHM_MAP.keys()),
            textvariable=self.selected_algorithm,
            state="readonly",
            style="Lab.TCombobox",
            font=("Arial", 10),
        )
        algorithm_picker.pack(fill="x", padx=16)

        self.compress_button = tk.Button(
            rail,
            text="Compress",
            bg=COMPRESS,
            fg=PAPER,
            activebackground=INK,
            activeforeground=PAPER,
            bd=1,
            relief="solid",
            font=("Arial", 11, "bold"),
            command=self.compress_button_clicked,
            padx=14,
            pady=11,
        )
        self.compress_button.pack(fill="x", padx=16, pady=(18, 8))

        tk.Label(
            rail,
            textvariable=self.status_text,
            bg=PANEL,
            fg=MUTED,
            wraplength=178,
            justify="left",
            font=("Arial", 9),
        ).pack(anchor="w", padx=16, pady=(8, 16))

        metric_strip = tk.Frame(workbench, bg=PAPER, highlightbackground=INK, highlightthickness=1)
        metric_strip.grid(row=0, column=1, sticky="ew")
        metric_strip.grid_columnconfigure((0, 1, 2, 3), weight=1)
        self.metric_values: dict[str, tk.Label] = {}
        metrics = (
            ("ORIGINAL SIZE", "original_size"),
            ("COMPRESSED SIZE", "compressed_size"),
            ("RATIO", "ratio"),
            ("EXECUTION TIME", "execution_time"),
        )
        for column, (label, key) in enumerate(metrics):
            metric = tk.Frame(metric_strip, bg=PAPER, highlightbackground=RULE, highlightthickness=1)
            metric.grid(row=0, column=column, sticky="ew")
            tk.Label(
                metric,
                text=label,
                bg=PAPER,
                fg=MUTED,
                font=("Arial", 8, "bold"),
            ).pack(anchor="w", padx=12, pady=(10, 0))
            value = tk.Label(
                metric,
                text="--",
                bg=PAPER,
                fg=INK,
                font=("Arial", 18, "bold"),
            )
            value.pack(anchor="w", padx=12, pady=(2, 10))
            self.metric_values[key] = value

        compare = tk.Frame(workbench, bg=PAPER)
        compare.grid(row=1, column=1, sticky="nsew")
        compare.grid_columnconfigure(0, weight=1)
        compare.grid_columnconfigure(1, weight=1)
        compare.grid_rowconfigure(1, weight=1)

        self.input_text = self._build_text_pane(compare, "ORIGINAL INPUT", 0)
        self.output_text = self._build_text_pane(compare, "COMPRESSED OUTPUT", 1)
        self.output_text.configure(state="disabled")

        trace = tk.Frame(workbench, bg=PAPER, highlightbackground=INK, highlightthickness=1)
        trace.grid(row=2, column=1, sticky="ew")
        tk.Label(
            trace,
            text="TRACE",
            bg=PAPER,
            fg=TRACE,
            font=("Arial", 9, "bold"),
        ).pack(side="left", padx=(12, 8), pady=12)
        self.trace_label = tk.Label(
            trace,
            text="waiting for input -> algorithm selection -> encoded output",
            bg=PAPER,
            fg=INK,
            font=("Arial", 10, "bold"),
        )
        self.trace_label.pack(side="left", pady=12)

    def _build_text_pane(self, parent: tk.Frame, title: str, column: int) -> tk.Text:
        wrapper = tk.Frame(parent, bg=PAPER, highlightbackground=INK, highlightthickness=1)
        wrapper.grid(row=0, column=column, rowspan=2, sticky="nsew")
        wrapper.grid_rowconfigure(1, weight=1)
        wrapper.grid_columnconfigure(0, weight=1)
        tk.Label(
            wrapper,
            text=title,
            bg=PAPER,
            fg=INK,
            font=("Arial", 9, "bold"),
        ).grid(row=0, column=0, sticky="w", padx=12, pady=(10, 4))
        text = tk.Text(
            wrapper,
            bg=PANEL,
            fg=INK,
            insertbackground=COMPRESS,
            selectbackground=BIT,
            selectforeground=INK,
            relief="flat",
            bd=0,
            wrap="word",
            font=("Consolas", 11),
            padx=12,
            pady=10,
        )
        text.grid(row=1, column=0, sticky="nsew", padx=12, pady=(0, 12))
        return text

    def _draw_logo(self, canvas: tk.Canvas) -> None:
        canvas.create_oval(13, 13, 21, 21, outline=INK, width=2)
        for end_x, end_y in ((17, 3), (31, 17), (17, 31), (3, 17)):
            canvas.create_line(17, 17, end_x, end_y, fill=INK, width=2)
        canvas.create_line(7, 7, 27, 27, fill=COMPRESS, width=2)
        canvas.create_line(27, 7, 7, 27, fill=COMPRESS, width=2)

    def _draw_machine_illustration(self, canvas: tk.Canvas) -> None:
        canvas.create_rectangle(220, 18, 536, 248, outline=INK, width=2, fill=PANEL)
        for x in range(240, 520, 64):
            canvas.create_rectangle(x, 36, x + 48, 226, outline=INK, width=1, fill="#D8D3C8")
            canvas.create_rectangle(x + 8, 52, x + 40, 82, outline=INK, width=1, fill="#BDB7AA")
            canvas.create_rectangle(x + 8, 100, x + 40, 118, outline=INK, width=1, fill=COMPRESS)
            canvas.create_oval(x + 11, 142, x + 25, 156, outline=INK, width=1, fill=PAPER)
            canvas.create_oval(x + 26, 142, x + 40, 156, outline=INK, width=1, fill=PAPER)

        canvas.create_rectangle(150, 168, 372, 274, outline=INK, width=2, fill="#DCD8CE")
        canvas.create_rectangle(190, 120, 342, 202, outline=INK, width=2, fill=PAPER)
        canvas.create_line(198, 140, 331, 140, fill=RULE, width=2)
        canvas.create_line(198, 162, 331, 162, fill=COMPRESS, width=3)
        canvas.create_line(198, 184, 331, 184, fill=RULE, width=2)

        canvas.create_rectangle(60, 174, 176, 246, outline=INK, width=2, fill=PAPER)
        for x in range(72, 160, 16):
            canvas.create_line(x, 216, x + 10, 216, fill=INK, width=1)
        canvas.create_rectangle(72, 188, 142, 206, outline=INK, width=1, fill="#D8D3C8")
        canvas.create_line(22, 260, 526, 260, fill=INK, width=2)
        canvas.create_line(188, 274, 172, 298, fill=INK, width=2)
        canvas.create_line(342, 274, 368, 298, fill=INK, width=2)
        canvas.create_polygon(404, 92, 456, 78, 470, 138, 416, 152, outline=INK, fill=PAPER, width=2)
        canvas.create_line(416, 108, 456, 98, fill=RULE, width=1)
        canvas.create_line(420, 122, 460, 112, fill=RULE, width=1)
        canvas.create_text(420, 232, text="bits -> tree -> stream", fill=INK, font=("Arial", 10, "bold"))

    def _upload_file(self) -> None:
        path = filedialog.askopenfilename(
            title="Select a text file",
            filetypes=(("Text files", "*.txt"), ("All files", "*.*")),
        )
        if not path:
            return
        try:
            with open(path, "r", encoding="utf-8") as file:
                contents = file.read()
        except OSError as exc:
            messagebox.showerror("Could not load file", str(exc))
            return

        self.input_text.delete("1.0", tk.END)
        self.input_text.insert("1.0", contents)
        self.status_text.set("File loaded. Ready to compress.")

    def _focus_input(self) -> None:
        self.input_text.focus_set()
        self.input_text.see("1.0")

    def compress_button_clicked(self) -> None:
        data = self.input_text.get("1.0", "end-1c")
        if not data:
            self.status_text.set("Add input text before compressing.")
            self._show_error_output("No input text. Paste text or upload a file first.")
            return

        selected_label = self.selected_algorithm.get()
        selected_algorithm = ALGORITHM_MAP[selected_label]
        self.compress_button.configure(state="disabled", bg=DISABLED)
        self.status_text.set(f"Compressing with {selected_label}...")
        self._show_loading_splash(selected_label)

        worker = threading.Thread(
            target=self._run_algorithm_worker,
            args=(selected_label, selected_algorithm, data),
            daemon=True,
        )
        worker.start()
        self.after(80, self._poll_result_queue)

    def _run_algorithm_worker(
        self,
        selected_label: str,
        selected_algorithm: AlgorithmFunction,
        data: str,
    ) -> None:
        started = time.perf_counter()
        try:
            compressed_data, original_size, compressed_size = selected_algorithm(data)
            elapsed_ms = (time.perf_counter() - started) * 1000
            self.result_queue.put(
                (
                    "success",
                    {
                        "algorithm": selected_label,
                        "compressed_data": compressed_data,
                        "original_size": original_size,
                        "compressed_size": compressed_size,
                        "elapsed_ms": elapsed_ms,
                    },
                )
            )
        except Exception as exc:  # UI reports algorithm readiness and runtime failures.
            elapsed_ms = (time.perf_counter() - started) * 1000
            self.result_queue.put(
                (
                    "error",
                    {
                        "algorithm": selected_label,
                        "error": exc,
                        "elapsed_ms": elapsed_ms,
                    },
                )
            )

    def _poll_result_queue(self) -> None:
        try:
            status, payload = self.result_queue.get_nowait()
        except queue.Empty:
            self.after(80, self._poll_result_queue)
            return

        elapsed = time.perf_counter() - self.compress_started_at
        remaining_ms = max(0, int((0.85 - elapsed) * 1000))
        self.after(remaining_ms, lambda: self._finish_compression(status, payload))

    def _finish_compression(self, status: str, payload: Any) -> None:
        self._hide_loading_splash()
        self.compress_button.configure(state="normal", bg=COMPRESS)

        if status == "success":
            self._render_success(payload)
            return

        self._render_error(payload)

    def _render_success(self, payload: dict[str, Any]) -> None:
        compressed_size = payload["compressed_size"]
        original_size = payload["original_size"]
        ratio = self._format_ratio(original_size, compressed_size)
        elapsed_ms = payload["elapsed_ms"]

        self.metric_values["original_size"].configure(text=f"{original_size} bits")
        self.metric_values["compressed_size"].configure(text=f"{compressed_size} bits")
        self.metric_values["ratio"].configure(text=ratio)
        self.metric_values["execution_time"].configure(text=f"{elapsed_ms:.1f} ms")
        self.status_text.set("Compression complete.")
        self.trace_label.configure(
            text=f"{payload['algorithm']} -> size delta -> encoded output",
            fg=REGISTER,
        )

        self.output_text.configure(state="normal")
        self.output_text.delete("1.0", tk.END)
        self.output_text.insert("1.0", str(payload["compressed_data"]))
        self.output_text.configure(state="disabled")

    def _render_error(self, payload: dict[str, Any]) -> None:
        self.metric_values["original_size"].configure(text="--")
        self.metric_values["compressed_size"].configure(text="--")
        self.metric_values["ratio"].configure(text="--")
        self.metric_values["execution_time"].configure(text=f"{payload['elapsed_ms']:.1f} ms")
        self.status_text.set("Algorithm is not ready yet.")
        self.trace_label.configure(
            text=f"{payload['algorithm']} -> implementation needed -> no output",
            fg=COMPRESS,
        )
        self._show_error_output(str(payload["error"]))

    def _show_error_output(self, message: str) -> None:
        self.output_text.configure(state="normal")
        self.output_text.delete("1.0", tk.END)
        self.output_text.insert("1.0", message)
        self.output_text.configure(state="disabled")

    def _format_ratio(self, original_size: int, compressed_size: int) -> str:
        if compressed_size == 0:
            return "n/a"
        return f"{original_size / compressed_size:.2f}x"

    def _show_loading_splash(self, algorithm: str) -> None:
        self.compress_started_at = time.perf_counter()
        splash = tk.Toplevel(self)
        splash.title("Compressing")
        splash.configure(bg=PAPER)
        splash.resizable(False, False)
        splash.transient(self)
        splash.grab_set()
        splash.geometry(self._centered_geometry(430, 240))
        splash.overrideredirect(True)

        frame = tk.Frame(splash, bg=PAPER, highlightbackground=INK, highlightthickness=2)
        frame.pack(fill="both", expand=True, padx=2, pady=2)

        tk.Label(
            frame,
            text="COMPRESSING INPUT",
            bg=PAPER,
            fg=COMPRESS,
            font=("Arial", 9, "bold"),
        ).pack(anchor="w", padx=24, pady=(24, 6))
        tk.Label(
            frame,
            text=algorithm,
            bg=PAPER,
            fg=INK,
            font=("Arial", 24, "bold"),
        ).pack(anchor="w", padx=24)

        canvas = tk.Canvas(frame, height=74, bg=PAPER, highlightthickness=0)
        canvas.pack(fill="x", padx=24, pady=18)
        self._draw_loading_pipeline(canvas)

        tk.Label(
            frame,
            text="input -> frequency table -> encoded bitstream",
            bg=PAPER,
            fg=MUTED,
            font=("Arial", 10, "bold"),
        ).pack(anchor="w", padx=24)

        self.loading_window = splash

    def _draw_loading_pipeline(self, canvas: tk.Canvas) -> None:
        y = 35
        boxes = ((10, "INPUT"), (140, "TREE"), (270, "OUTPUT"))
        for x, label in boxes:
            canvas.create_rectangle(x, y - 18, x + 90, y + 18, outline=INK, fill=PANEL, width=1)
            canvas.create_text(x + 45, y, text=label, fill=INK, font=("Arial", 9, "bold"))
        canvas.create_line(100, y, 140, y, fill=COMPRESS, width=3, arrow=tk.LAST)
        canvas.create_line(230, y, 270, y, fill=COMPRESS, width=3, arrow=tk.LAST)
        for offset in (0, 12, 24):
            canvas.create_line(20 + offset, 58, 48 + offset, 58, fill=RULE, width=2)
        canvas.create_oval(174, 54, 184, 64, outline=TRACE, width=2)
        canvas.create_oval(198, 54, 208, 64, outline=TRACE, width=2)
        canvas.create_line(179, 54, 191, 45, fill=TRACE, width=2)
        canvas.create_line(203, 54, 191, 45, fill=TRACE, width=2)

    def _hide_loading_splash(self) -> None:
        if self.loading_window is not None:
            self.loading_window.grab_release()
            self.loading_window.destroy()
            self.loading_window = None

    def _centered_geometry(self, width: int, height: int) -> str:
        self.update_idletasks()
        x = self.winfo_x() + (self.winfo_width() // 2) - (width // 2)
        y = self.winfo_y() + (self.winfo_height() // 2) - (height // 2)
        return f"{width}x{height}+{x}+{y}"


if __name__ == "__main__":
    app = CompressionLabApp()
    app.mainloop()
