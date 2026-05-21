import { BaseForm } from "components/ResumeForm/Form";
import { Input, Textarea } from "components/ResumeForm/Form/InputGroup";
import { useAppDispatch, useAppSelector } from "lib/redux/hooks";
import { changeProfile, selectProfile } from "lib/redux/resumeSlice";
import { ResumeProfile } from "lib/redux/types";

export const ProfileForm = () => {
  const profile = useAppSelector(selectProfile);
  const dispatch = useAppDispatch();
  const {
    name,
    firstName,
    lastName,
    address,
    github,
    linkedin,
    email,
    phone,
    url,
    summary,
    location,
  } = profile;

  const handleProfileChange = (field: keyof ResumeProfile, value: string) => {
    dispatch(changeProfile({ field, value }));
  };

  return (
    <BaseForm>
      <div className="grid grid-cols-6 gap-3">
        <Input
          label="Name"
          labelClassName="col-span-full"
          name="name"
          placeholder="Sal Khan"
          value={name}
          onChange={handleProfileChange}
        />
        <Input
          label="First Name"
          labelClassName="col-span-3"
          name="firstName"
          placeholder="Sal"
          value={firstName}
          onChange={handleProfileChange}
        />
        <Input
          label="Last Name"
          labelClassName="col-span-3"
          name="lastName"
          placeholder="Khan"
          value={lastName}
          onChange={handleProfileChange}
        />
        <Input
          label="Address"
          labelClassName="col-span-full"
          name="address"
          placeholder="Binghamton, NY"
          value={address}
          onChange={handleProfileChange}
        />
        <Input
          label="GitHub"
          labelClassName="col-span-3"
          name="github"
          placeholder="Github:Sathwik-N-B"
          value={github}
          onChange={handleProfileChange}
        />
        <Input
          label="LinkedIn"
          labelClassName="col-span-3"
          name="linkedin"
          placeholder="linkedin.com/in/sathwiknb"
          value={linkedin}
          onChange={handleProfileChange}
        />
        <Textarea
          label="Objective"
          labelClassName="col-span-full"
          name="summary"
          placeholder="Entrepreneur and educator obsessed with making education free for anyone"
          value={summary}
          onChange={handleProfileChange}
        />
        <Input
          label="Email"
          labelClassName="col-span-4"
          name="email"
          placeholder="hello@khanacademy.org"
          value={email}
          onChange={handleProfileChange}
        />
        <Input
          label="Phone"
          labelClassName="col-span-2"
          name="phone"
          placeholder="(123)456-7890"
          value={phone}
          onChange={handleProfileChange}
        />
        <Input
          label="Website"
          labelClassName="col-span-4"
          name="url"
          placeholder="linkedin.com/in/khanacademy"
          value={url}
          onChange={handleProfileChange}
        />
        <Input
          label="Location"
          labelClassName="col-span-2"
          name="location"
          placeholder="NYC, NY"
          value={location}
          onChange={handleProfileChange}
        />
      </div>
    </BaseForm>
  );
};
