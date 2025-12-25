from fastapi import FastAPI, UploadFile, File
from faster_whisper import WhisperModel
import shutil
import os
import re

app = FastAPI()

# ==========================
# LOAD WHISPER MODEL (NÂNG CẤP)
# ==========================
# medium nghe tiếng Việt tốt hơn small rất nhiều
model = WhisperModel(
    "small",
    device="cpu",
    compute_type="int8"
)

segments, _ = model.transcribe(
    audio_path,
    language="vi",
    beam_size=3,
    vad_filter=True
)

# ==========================
# TEXT NORMALIZATION
# ==========================
def normalize_text(text: str) -> str:
    text = text.lower().strip()

    replaces = {
        "một": "1",
        "hai": "2",
        "ba": "3",
        "bốn": "4",
        "năm": "5",
        "sáu": "6",
        "bảy": "7",
        "tám": "8",
        "chín": "9",
        "bật lên": "bật",
        "tắt đi": "tắt",
        "mở": "bật",
        "đóng": "tắt",
    }

    for k, v in replaces.items():
        text = text.replace(k, v)

    # bỏ ký tự thừa
    text = re.sub(r"[^\w\s]", "", text)
    return text

# ==========================
# SPEECH → TEXT (STT)
# ==========================
def speech_to_text(audio_path: str) -> str:
    segments, _ = model.transcribe(
        audio_path,
        language="vi",
        beam_size=5
    )

    text = " ".join(seg.text for seg in segments)
    return normalize_text(text)

# ==========================
# NLP RULE-BASED AI (SMART HOME)
# ==========================
def parse_command(text: str):
    actions = []
    speech = ""

    # -------- ĐÈN BẬT --------
    if re.search(r"(bật).*(đèn)", text):
        nums = re.findall(r"\d+", text)
        if not nums:
            nums = ["1"]  # mặc định đèn 1

        for n in nums:
            actions.append({
                "type": "LIGHT",
                "id": int(n) - 1,
                "value": 1
            })

        speech = "Đã bật đèn"

    # -------- ĐÈN TẮT --------
    elif re.search(r"(tắt).*(đèn)", text):
        nums = re.findall(r"\d+", text)
        if not nums:
            nums = ["1"]

        for n in nums:
            actions.append({
                "type": "LIGHT",
                "id": int(n) - 1,
                "value": 0
            })

        speech = "Đã tắt đèn"

    # -------- NHIỆT ĐỘ --------
    elif re.search(r"(nhiệt độ|nóng|lạnh)", text):
        actions.append({
            "type": "SENSOR",
            "sensor": "temperature"
        })
        speech = "Đang kiểm tra nhiệt độ"

    # -------- ĐỘ ẨM --------
    elif re.search(r"(độ ẩm|ẩm|khô)", text):
        actions.append({
            "type": "SENSOR",
            "sensor": "humidity"
        })
        speech = "Đang kiểm tra độ ẩm"

    else:
        speech = "Tôi chưa hiểu lệnh"

    return {
        "text": text,
        "actions": actions,
        "speech": speech
    }

# ==========================
# API: VOICE → AI
# ==========================
@app.post("/ai/voice")
async def ai_voice(file: UploadFile = File(...)):
    temp_path = f"temp_{file.filename}"

    with open(temp_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    text = speech_to_text(temp_path)
    result = parse_command(text)

    os.remove(temp_path)

    print("🎙️ STT:", text)
    print("🤖 RESULT:", result)

    return result

# ==========================
# API: TEXT → AI (TEST POSTMAN)
# ==========================
@app.post("/parse")
async def parse_text(data: dict):
    text = normalize_text(data.get("text", ""))
    result = parse_command(text)

    print("🧠 TEXT:", text)
    print("🤖 RESULT:", result)

    return result
