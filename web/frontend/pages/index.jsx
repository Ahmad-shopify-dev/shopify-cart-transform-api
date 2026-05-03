import {
  Card,
  Page,
  Layout,
  TextContainer,
  Image,
  Stack,
  Link,
  Text,
  Form,
  Button,
  FormLayout,
} from "@shopify/polaris";
import { TitleBar, useAppBridge } from "@shopify/app-bridge-react";
import { useTranslation, Trans } from "react-i18next";

import { trophyImage } from "../assets";

import { ProductsCard } from "../components";
import { useEffect, useState } from "react";

export default function HomePage() {
  const { t } = useTranslation();

  const shopify = useAppBridge();

  const [targetProduct, setTargetProduct] = useState({}); // object of {id, title}
  const [bundleProduct, setBundleProduct] = useState({}); // object of {id, title}
  const [transform, setTransform]  = useState({}); // SHOULD BE AN OBJECT OF {id, metafield}


  const submitHandler = async (e) => {
    e.preventDefault(); 
    if(!targetProduct?.id || !bundleProduct?.id) {
      alert("Please choose variants first.");
      return;
    }
    const metafield = [
      targetProduct,
      bundleProduct
    ];
    const metafieldResponse = await fetch("/api/cart/create-transform", {
      method: 'POST',
      headers: {
        "Content-Type": "application/json"   
      },  
      body: JSON.stringify({       
        transform: {
          metafield,
          id: transform?.ownerId
        }  
      }) 
    });
    const response = await metafieldResponse.json(); 
    if(response.success) {
      setTransform(old => ({
        ...old,
        metafield: response.data
      }));

      setBundleProduct({});
      setTargetProduct({})
    }
  }
 
  const openProductPicker = async (target) => {
    const selection = await shopify.resourcePicker({
      type: 'product',
      multiple: false,
    }); 
    if(selection) {
      const product = selection[0];
      if(target === "target") {
        setTargetProduct({
          title: product.title,
          id: product.variants[0].id
        })
      } else {
        setBundleProduct({
          title: product.title,
          id: product.variants[0].id  
        })
      } 
    }   
  } 
  
  useEffect(() => {    
    (async function() { 
      const request = await fetch("/api/cart/transformations");
      const response = await request.json();
      console.log(response) 
      if(response && response.success) {  
        setTransform(response.data); 
      }
    })()
  }, [transform.id])


  return (
    <Page narrowWidth>
      <TitleBar title={t("HomePage.title")} />
      <Layout> 
        <Layout.Section>
          <Card sectioned title="Cart Transfrom API">
            <Form onSubmit={submitHandler}>
              <FormLayout>
 
                {/* SELECTING TARGET PRODUCT */}
                <Button onClick={() => openProductPicker("target")}>Selecte Parent Product</Button>
                {
                  targetProduct?.id &&
                  <ul> 
                    <li>{ targetProduct.title }</li>
                    <li>{ targetProduct.id }</li>
                  </ul>
                }

                <Button onClick={() => openProductPicker("bundle")}>Selecte Bundle Product</Button>
                { 
                  bundleProduct?.id && 
                  <ul> 
                    <li>{bundleProduct.title }</li>
                    <li>{bundleProduct.id }</li>
                  </ul> 
                }


                <Button submit>Save</Button>
              </FormLayout>
            </Form>
          </Card>
          {
            transform.metafield && 
            <Card sectioned>
              {
                transform?.metafield?.jsonValue?.transform?.map(metafield => (
                  <div key={metafield.id}>
                    <h3>Product</h3>
                    <ul>
                      <li>{ metafield.title }</li>
                      <li>{ metafield.id }</li>
                    </ul>
                  </div>
                ))
              }
                <h2>Last Updated: { transform?.metafield?.updatedAt }</h2>
            </Card>
          }
        </Layout.Section>
      </Layout>
    </Page>
  );
}
