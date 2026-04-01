let url = "https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=IBM&apikey=NI0APLHFOBEE07KV."
// NI0APLHFOBEE07KV.
async function getData() {
    let response = await fetch(url);
    let data = await response.json();
    
    let timeSeries = data["Time Series (Daily)"];
    const dates = Object.keys(timeSeries);
    
    const ld = (timeSeries[dates[0]])["4. close"];
    const onem = (timeSeries[dates[29]])["4. close"];
    const twom = (timeSeries[dates[59]])["4. close"];
    const threem = (timeSeries[dates[89]])["4. close"];
  
  
    let card = document.createElement("div");
    card.className = "card";
    card.innerHTML = "<h2>IBM Stock Price</h2>"
    // card.innerHTML = `
    //     <h2>IBM Stock Price</h2>
    //     <p>Last Day: $${ld}</p>
    //     <p>1 Month Ago: $${onem}</p>
    //     <p>2 Months Ago: $${twom}</p>
    //     <p>3 Months Ago: $${threem}</p>
    // `;
    document.querySelector(".container").appendChild(card);
  
}

getData();