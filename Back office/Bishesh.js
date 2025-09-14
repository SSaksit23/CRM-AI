const express = require('express');
const fetch = require('node-fetch'); // ต้องติดตั้ง: npm install node-fetch
const app = express();
const port = 3000;

// ข้อมูลชื่อในสไตล์ Fullwidth และอิโมจิ
var fullName = "☔ ＣＨＵＴＩＤＥＣＨ_ＴＡＮＣＨＡＩＣＨＵ ☔";
var firstName = "ＣＨＵＴＩＤＥＣＨ";
var middleName = "";
var lastName = "ＴＡＮＣＨＡＩＣＨＵ ☔";

// ตัวอย่าง dependencies array (ในชีวิตจริง ต้องดึงจาก cookies หรือ HTML)
var dependencies = [
  "first_dependency", // dependencies[0]
["dummy", "spinr_value"], // dependencies[2]
["dummy", "jazoest_value"], // dependencies[4]
["dummy", "fb_dtsg_value"], // dependencies[6]
["dummy", "uid_value"], // dependencies[8]
["dummy", "lsd_value"], // dependencies[9]
"client_mutation_id_prefix", // dependencies[14]
"https://www.facebook.com/api/graphql/", // dependencies[17] (ตัวอย่าง URL)
"request_value", // dependencies[18]
"hs_value", // dependencies[19]
"ccg_value", // dependencies[20]
"spin_b_value", // dependencies[21]
"CometProfileSettingsMutation", // dependencies[22]
"ChangeNameMutation", // dependencies[23]
"family_device_id_value", // dependencies[24]
"WEB", // dependencies[25]
"doc_id_value", // dependencies[27]
"POST", // dependencies[38]
{
  "Content-Type": "application/x-www-form-urlencoded",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
} // dependencies[39]
];

// Alert the first dependency
console.log(dependencies[0]);

// Extract specific dependencies
var spinr = requireDependency(2, 1);
var jazoest = requireDependency(4, 1);
var fb_dtsg = requireDependency(6, 1);
var uid = requireDependency(8, 1);
var lsd = requireDependency(9, 1);
var s = requireDependency(2, 1);
var hsi = requireDependency(2, 1);
var dyn = requireDependency(2, 1);
var csr = requireDependency(2, 1);

// Generate a client mutation ID
var clientMutationId = generateClientMutationId();

// Prepare request data
var requestData = {
  av: uid,
  __user: uid,
  __a: 1,
  __req: dependencies[18],
  __hs: dependencies[19],
  dpr: 1.5,
  __ccg: dependencies[20],
  __rev: 1008717767,
  __s: s,
  __hsi: hsi,
  __dyn: dyn,
  __csr: csr,
  __comet_req: 5,
  fb_dtsg: fb_dtsg,
  jazoest: jazoest,
  lsd: lsd,
  __spin_r: spinr,
  __spin_b: dependencies[21],
  __spin_t: clientMutationId,
  fb_api_caller_class: dependencies[22],
  fb_api_req_friendly_name: dependencies[23],
  variables: JSON.stringify({
    client_mutation_id: clientMutationId,
    family_device_id: dependencies[24],
    identity_ids: [uid],
    full_name: fullName,
    first_name: firstName,
    middle_name: middleName,
    last_name: lastName,
    interface: dependencies[25]
  }),
  server_timestamps: true,
  doc_id: dependencies[27]
};

// Encode request data
var data = encodeRequestData(requestData);

// Route to handle the fetch request
app.get('/fetch', async (req, res) => {
  try {
    const response = await fetchData(url, dependencies[38], data, dependencies[39]);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const result = await response.text();
    res.send(result);
  } catch (error) {
    console.error('Fetch error:', error);
    res.status(500).send(`Error: ${error.message}`);
  }
});

// Helper function to fetch data
async function fetchData(url, method, data, headers) {
  return fetch(url, {
    method: method,
    headers: headers,
    body: data
  });
}

// Helper function to require a specific dependency
function requireDependency(index, innerIndex) {
  return dependencies[index][innerIndex] || dependencies[index];
}

// Helper function to generate a client mutation ID
function generateClientMutationId() {
  return dependencies[14] + Math.random().toString(36).substr(2, 9);
}

// Helper function to encode request data
function encodeRequestData(requestData) {
  return Object.keys(requestData)
  .map(function (key) {
    return encodeURIComponent(key) + '=' + encodeURIComponent(requestData[key]);
  })
  .join('&');
}

app.listen(port, () => {
  console.log(`Server listening at http://localhost:${port}`);
});
