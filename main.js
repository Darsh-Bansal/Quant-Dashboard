// NI0APLHFOBEE07KV.
// GUQMKDHZ7Q3AG32F.
async function getData(comp) {
    let url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${comp}&apikey=GUQMKDHZ7Q3AG32F`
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
    card.innerHTML += `
        <h2>${comp} Stock Price</h2>
        <p>Last Day: $${ld}</p>
        <p>1 Month Ago: $${onem}</p>
        <p>2 Months Ago: $${twom}</p>
        <p>3 Months Ago: $${threem}</p>
    `;
    document.querySelector(".container").appendChild(card);
    
}

const stocks = [
  "IBM","AAPL", "MSFT", "GOOGL", "AMZN", "TSLA",
  "JPM", "GS", "NVDA",
  "RELIANCE.NS", "TCS.NS", "INFY.NS"
];

stocks.forEach(element => {
    getData(element)
});