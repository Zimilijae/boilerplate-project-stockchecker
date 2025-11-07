'use strict';

const https = require('https');

const likes = new Map(); // stock => Set of IPs

function getStockPrice(symbol) {
  return new Promise((resolve, reject) => {
    const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${symbol}&apikey=${process.env.API_KEY}`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const price = parseFloat(json['Global Quote']['05. price']);
          resolve(isNaN(price) ? null : price);
        } catch (e) {
          resolve(null);
        }
      });
    }).on('error', reject);
  });
}

module.exports = function (app) {

  app.route('/api/stock-prices')
    .get(async function (req, res){
      const stocks = req.query.stock;
      const like = req.query.like === 'true';
      const ip = req.ip || req.connection.remoteAddress;

      let stockArray = Array.isArray(stocks) ? stocks : stocks ? [stocks] : [];
      if (stockArray.length === 0) {
        return res.json({ error: 'no stock provided' });
      }

      if (stockArray.length === 1) {
        const stock = stockArray[0].toUpperCase();
        const price = await getStockPrice(stock);
        if (!price) return res.json({ error: 'invalid stock' });

        let stockLikes = likes.get(stock) || new Set();
        if (like && !stockLikes.has(ip)) {
          stockLikes.add(ip);
          likes.set(stock, stockLikes);
        }

        res.json({ stockData: { stock, price, likes: stockLikes.size } });
      } else if (stockArray.length === 2) {
        const [stock1, stock2] = stockArray.map(s => s.toUpperCase());
        const price1 = await getStockPrice(stock1);
        const price2 = await getStockPrice(stock2);
        if (!price1 || !price2) return res.json({ error: 'invalid stock' });

        let likes1 = likes.get(stock1) || new Set();
        let likes2 = likes.get(stock2) || new Set();
        if (like) {
          if (!likes1.has(ip)) likes1.add(ip);
          if (!likes2.has(ip)) likes2.add(ip);
          likes.set(stock1, likes1);
          likes.set(stock2, likes2);
        }

        const rel_likes = likes1.size - likes2.size;
        res.json({
          stockData: [
            { stock: stock1, price: price1, rel_likes: rel_likes },
            { stock: stock2, price: price2, rel_likes: -rel_likes }
          ]
        });
      } else {
        res.json({ error: 'invalid number of stocks' });
      }
    });
    
};
