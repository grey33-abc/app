import * as Notifications from "expo-notifications";
import { View, Text, StyleSheet, Switch, TouchableOpacity, TextInput, ScrollView } from "react-native";
import { useEffect, useState } from "react";
import * as Speech from 'expo-speech';
import { Audio } from 'expo-av';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true, // 🔊 CÓ TIẾNG
    shouldSetBadge: true,
  }) as any,
});



const API = "http://192.168.1.143:3000";

export default function Dashboard() {
  const [lights, setLights] = useState<boolean[]>([false, false, false]);
  const [temp, setTemp] = useState<number>(0);
  const [hum, setHum] = useState<number>(0);
  const [gas, setGas] = useState<number>(0);
  const [sound, setSound] = useState<number>(0);
  const [oldPass, setOldPass] = useState<string>("");
  const [newPass, setNewPass] = useState<string>("");
  const [doorStatus, setDoorStatus] = useState<string>("CLOSED");
  const [alertedGas, setAlertedGas] = useState(false);
  const [alertedFire, setAlertedFire] = useState(false);
  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);



  useEffect(() => {
    Notifications.requestPermissionsAsync();

    (async () => {
      await Notifications.requestPermissionsAsync();
      Speech.speak("Hệ thống đã sẵn sàng", { language: "vi-VN" });
    })();

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/sensors/latest`);
        const data: any = await res.json();

        setTemp(Number(data.temperature ?? 0));
        setHum(Number(data.humidity ?? 0));
        setGas(Number(data.light_value ?? data.gas ?? 0));
        setSound(Number(data.sound ?? 0));

        if (data.fire) {
          triggerNotification("🔥 CẢNH BÁO CHÁY", "Vui lòng kiểm tra ngay");
          setAlertedFire(true);
        }
        if (data.fire === 0 && alertedFire) {
          setAlertedFire(false);
        }
        if (data.gas > 500 && !alertedGas) {
          triggerNotification("⚠️ CẢNH BÁO KHÍ GAS", "Nồng độ khí gas vượt ngưỡng an toàn");

        }
        if (data.gas <= 500 && alertedGas) {
          setAlertedGas(false);
        }

      } catch (e) {

      }
    }, 2000);

    const fetchDoorStatus = async () => {
    try {
      const res = await fetch(`${API}/api/door/status`);
      const data = await res.json();
      setDoorStatus(data.status);
    } catch (e) { }
    
  };
    fetchDoorStatus();
  const doorTimer = setInterval(fetchDoorStatus, 2000);

  return () => {
    clearInterval(timer);
    clearInterval(doorTimer);
  };
  }, []);

  

  const closeDoor = async () => {
    await fetch(`${API}/api/door/close`, { method: "POST" });
  };

  const triggerNotification = async (title: string, body: string) => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: "default",
      },
      trigger: null,
    });
  };


  const toggleLight = async (id: number) => {
    const copy = [...lights];
    copy[id] = !copy[id];
    setLights(copy);

    await fetch(`${API}/api/light`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, val: copy[id] ? 1 : 0 }),
    });
  };

  const openDoor = async () => {
    await fetch(`${API}/api/door/open`, { method: "POST" });
  };

  const changePassword = async () => {
    await fetch(`${API}/api/door/password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPass }),
    });
    setOldPass("");
    setNewPass("");
  };

  const sendTextToAI = async (text: string) => {
    try {
      const res = await fetch(`${API}/api/ai/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      const data = await res.json();

      console.log("📡 AI RESPONSE:", data);

      if (data.speech) {
        Speech.stop();
        Speech.speak(data.speech, { language: "vi-VN" });
      }
    } catch (e) {
      console.log("AI ERROR:", e);
    }
  };


  const startRecording = async () => {
    try {
      await Audio.requestPermissionsAsync();
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );

      setRecording(recording);
    } catch (err) {
      console.log("Recording error", err);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;

    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    setRecording(null);

    // 🔥 RESET AUDIO MODE ĐỂ NÓI ĐƯỢC
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    });

    const formData = new FormData();
    formData.append("audio", {
      uri,
      name: "voice.wav",
      type: "audio/wav",
    } as any);

    const res = await fetch(`${API}/api/ai/voice`, {
      method: "POST",
      body: formData,
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });

    const data = await res.json();

    console.log("🎙️ STT TEXT:", data.text);

    // 🔥 GỬI TEXT VỪA NÓI CHO AI COMMAND
    if (data.text) {
      await sendTextToAI(data.text);
    }
  };


  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🏠 Smart Home IoT</Text>
      </View>

      <View style={styles.sensorRow}>
        <Sensor title="NHIỆT ĐỘ" value={`${temp}°C`} />
        <Sensor title="ĐỘ ẨM" value={`${hum}%`} />
        <Sensor title="KHÍ GAS" value={`${gas} ppm`} />
        <Sensor title="TIẾNG ỒN" value={`${sound} dB`} />
      </View>

      <Text style={styles.section}>💡 Thiết Bị Chiếu Sáng</Text>
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.lightCard}>
          <Text style={styles.lightText}>Đèn PCF {i + 1}</Text>
          <Switch value={lights[i]} onValueChange={() => toggleLight(i)} />
        </View>
      ))}

      <TouchableOpacity
        style={{
          margin: 15,
          backgroundColor: recording ? "#ef4444" : "#7c3aed",
          padding: 14,
          borderRadius: 14,
          alignItems: "center",
        }}
        onPress={recording ? stopRecording : startRecording}
      >
        <Text style={{ color: "#fff", fontWeight: "bold" }}>
          🎤 {recording ? "DỪNG" : "NÓI"}
        </Text>
      </TouchableOpacity>



      <View style={styles.doorCard}>
        <Text style={styles.section}>🔐 Cửa An Ninh</Text>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            backgroundColor: "#f8fafc",
            padding: 12,
            borderRadius: 10,
            marginBottom: 14,
          }}
        >
          <Text style={{ color: "#475569" }}>Trạng thái</Text>
          <Text
            style={{
              fontWeight: "bold",
              color:
                doorStatus === "OPEN"
                  ? "#16a34a"
                  : doorStatus === "LOCKED"
                    ? "#dc2626"
                    : "#0f172a",
            }}
          >
            {doorStatus === "OPEN"
              ? "ĐANG MỞ"
              : doorStatus === "LOCKED"
                ? "BỊ KHÓA"
                : "ĐÃ ĐÓNG"}
          </Text>
        </View>

        {/* 2 NÚT 50 : 50 */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <TouchableOpacity
            style={[
              styles.openBtn,
              {
                flex: 1,
                backgroundColor: doorStatus === "OPEN" ? "#9ca3af" : "#22c55e",
              },
            ]}
            disabled={doorStatus === "OPEN"}
            onPress={openDoor}
          >
            <Text style={{ color: "#fff", fontWeight: "bold" }}>MỞ CỬA</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.openBtn,
              {
                flex: 1,
                backgroundColor: doorStatus === "CLOSED" ? "#9ca3af" : "#e5e7eb",
              },
            ]}
            disabled={doorStatus === "CLOSED"}
            onPress={closeDoor}
          >
            <Text style={{ color: "#334155", fontWeight: "bold" }}>ĐÓNG</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.passCard}>
        <Text style={styles.section}>🔑 Đổi Mật Khẩu</Text>
        <TextInput placeholder="Mật khẩu cũ" style={styles.input} secureTextEntry value={oldPass} onChangeText={setOldPass} />
        <TextInput placeholder="Mật khẩu mới (4 số)" style={styles.input} secureTextEntry value={newPass} onChangeText={setNewPass} />
        <TouchableOpacity style={styles.saveBtn} onPress={changePassword}>
          <Text style={{ color: "#fff" }}>CẬP NHẬT</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );


}

function Sensor({ title, value }: { title: string; value: string }) {
  return (
    <View style={styles.sensorCard}>
      <Text style={styles.sensorTitle}>{title}</Text>
      <Text style={styles.sensorValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f4f6fb" },
  header: { padding: 25, backgroundColor: "#7c3aed" },
  headerTitle: { color: "#fff", fontSize: 22, fontWeight: "bold" },

  sensorRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", padding: 15 },
  sensorCard: { backgroundColor: "#fff", width: "48%", padding: 15, borderRadius: 12, marginBottom: 12 },
  sensorTitle: { color: "#64748b", fontSize: 12 },
  sensorValue: { fontSize: 20, fontWeight: "bold" },

  section: { fontSize: 16, fontWeight: "bold", marginVertical: 10, marginLeft: 15 },

  lightCard: { backgroundColor: "#fff", marginHorizontal: 15, marginBottom: 10, padding: 15, borderRadius: 12, flexDirection: "row", justifyContent: "space-between" },
  lightText: { fontSize: 14 },

  doorCard: { backgroundColor: "#fff", margin: 15, padding: 15, borderRadius: 12 },
  openBtn: { backgroundColor: "#22c55e", padding: 12, borderRadius: 10, alignItems: "center" },

  passCard: { backgroundColor: "#fff", margin: 15, padding: 15, borderRadius: 12 },
  input: { borderWidth: 1, borderColor: "#e5e7eb", padding: 10, borderRadius: 10, marginBottom: 10 },
  saveBtn: { backgroundColor: "#2563eb", padding: 12, borderRadius: 10, alignItems: "center" },
});
