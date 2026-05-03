// @ts-check
import { join } from "path";
import { readFileSync } from "fs";
import express from "express";
import serveStatic from "serve-static";

import shopify from "./shopify.js";
import productCreator from "./product-creator.js";
import PrivacyWebhookHandlers from "./privacy.js";

const PORT = parseInt(
  process.env.BACKEND_PORT || process.env.PORT || "3000",
  10
);

const STATIC_PATH =
  process.env.NODE_ENV === "production"
    ? `${process.cwd()}/frontend/dist`
    : `${process.cwd()}/frontend/`;

const app = express();

// Set up Shopify authentication and webhook handling
app.get(shopify.config.auth.path, shopify.auth.begin());
app.get(
  shopify.config.auth.callbackPath,
  shopify.auth.callback(),
  shopify.redirectToShopifyOrAppRoot()
);
app.post(
  shopify.config.webhooks.path,
  shopify.processWebhooks({ webhookHandlers: PrivacyWebhookHandlers })
);

// If you are adding routes outside of the /api path, remember to
// also add a proxy rule for them in web/frontend/vite.config.js

app.use("/api/*", shopify.validateAuthenticatedSession());

app.use(express.json());

app.get("/api/products/count", async (_req, res) => {
  const client = new shopify.api.clients.Graphql({
    session: res.locals.shopify.session,
  });

  const countData = await client.request(`
    query shopifyProductCount {
      productsCount {
        count
      }
    }
  `);

  res.status(200).send({ count: countData.data.productsCount.count });
});

app.post("/api/products", async (_req, res) => {
  let status = 200;
  let error = null;

  try {
    await productCreator(res.locals.shopify.session);
  } catch (e) {
    console.log(`Failed to process products/create: ${e.message}`);
    status = 500;
    error = e.message;
  }
  res.status(status).send({ success: status === 200, error });
});

// GET ALREADY EXISTING TRANSFORMS
app.get("/api/cart/transformations", async(req, res) => {
  try {
    const client = new shopify.api.clients.Graphql({
      session: res.locals.shopify.session,
    });
    const response = await client.request(`
      query GetFunctions {
        shopifyFunctions(first: 10) {
          nodes {
            id
            apiType
            title
          }
        }
      }
    `);
    const cartTransforms = response.data?.shopifyFunctions;
    const filterTransforms = cartTransforms.nodes.find(
      (edge) => edge.title === "bundle-transform",
    );
    if(filterTransforms) {
      const cartTransform = await client.request(
        `query CartTransforms {
          cartTransforms(first: 10) {
            edges {
              node {
                id
                functionId
                metafield(namespace: "app", key: "function-configs") {
                  namespace
                  key
                  value
                  jsonValue
                  updatedAt
                }
              }
            }
          }
        }`,
      );

      const edges = cartTransform?.data?.cartTransforms?.edges;
      let transform = edges.find(
        (edge) => edge.node.functionId === filterTransforms.id,
      );
      transform = transform?.node
      if (!transform) {
        const createCartTransfrom = await client.request(
          `mutation CartTransformCreate(
            $functionId: String!,
            $blockOnFailure: Boolean = false
          ) {
            cartTransformCreate(
              functionId: $functionId
              blockOnFailure: $blockOnFailure
            ) {
              userErrors {
                field
                message
              }
              cartTransform {
                id
                functionId
                metafield(namespace: "app", key: "function-configs") {
                  namespace
                  key
                  type
                  value
                }
              }
            }
          }`,
          {
            variables: {
              functionId: filterTransforms.id,
              blockOnFailure: true,
            },
          },
        );
        transform = createCartTransfrom?.data?.cartTransformCreate?.cartTransform;
      }
      const data = {
        id: transform?.functionId,
        ownerId: transform?.id,
        metafield: transform.metafield ? transform.metafield: null,
      }
      return res.status(200).json({
        success: true,
        message: "Transform fetched successfully.",
        data,
      });
    } else {
      return res.status(401).json({
        success: false,
        message: "Function is not found for this shop",
        data: null,
      });
    }
  } catch(error) {
    return res.status(401).json({
      success: false,
      message: {error},
      data: null
    })
  }
});

// CREATE A CART TRANSFORM FOR THE FIRST TIME
app.post("/api/cart/create-transform", async(req, res) => {
  const { transform } = req.body;
  if (!transform.metafield || !transform.id) {
    return res.status(401).json({
      success: false,
      message: "Transform/id is missing in data.",
      data: null,
    });
  }

  const session = res.locals.shopify.session;
  if (!session) {
    return res.status(401).json({
      success: false,
      message: "Session is not authenticated",
      data: null,
    });
  }

  try {
    const client = new shopify.api.clients.Graphql({ session });

    const metafield = await client.request(
      `mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields {
            key
            namespace
            value
            jsonValue
            updatedAt
          }
          userErrors {
            field
            message
            code
          }
        }
      }`,
      {
        variables: {
          metafields: [
            {
              ownerId: transform.id,
              key: "function-configs",
              namespace: "app",
              value: JSON.stringify({transform: transform.metafield}),
              type: "json"
            }
          ]
        }
      }
    
    )
   
    return res.status(200).json({
      success: true,
      message: "Cart transformation is done.",
      data: metafield?.data?.metafieldsSet?.metafields[0],
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: { errors: error },
      data: null,
    });
  }
});

app.use(shopify.cspHeaders());
app.use(serveStatic(STATIC_PATH, { index: false }));

app.use("/*", shopify.ensureInstalledOnShop(), async (_req, res, _next) => {
  return res
    .status(200)
    .set("Content-Type", "text/html")
    .send(
      readFileSync(join(STATIC_PATH, "index.html"))
        .toString()
        .replace("%VITE_SHOPIFY_API_KEY%", process.env.SHOPIFY_API_KEY || "")
    );
});

app.listen(PORT);
