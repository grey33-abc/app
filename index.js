const express = require("express");
const mqtt = require("mqtt");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
    console.log(">>> HIT: ", req.method, req.url);
    next();
});

const mqttClient = mqtt.connect("mqtt://broker.emqx.io");

mqttClient.on("connect", () => {console.log("MQTT connected");});

app.post("/api/light", (req, res) => {
    const{id, val} = req.body;
    const payload = {
        type: "PCF_LED",
        id,
        val
    };

    mqttClient.publish("home/control", JSON.stringify(payload));
    res.json({success: true});
});

app.post("/api/door/open", (req, res) => {
    mqttClient.publish(
        "home/control",
        JSON.stringify({type: "SERVO", val:1})
    );
    res.json({success: true});
});

app.post("/api/door/password", (req, res) => {
    const {password} = req.body;
    mqttClient.publish("home/door/password", password);
    res.json({success : true});
});



app.listen(3000, () =>{
    console.log("Backend running on port 3000");
});

app.get("/ping", (req, res) => {
  res.send("PONG_OK");
});